# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""List the review threads of a Markdown file and reply in one of them.

comment.py list FILE [--json]
comment.py reply FILE THREAD_ID --name NAME (--body TEXT | --body-file PATH)

The threads are the Markdown OKF-Schema Studio review threads: two markers around a passage and a
`<!-- COMMENT:<id>:thread` block of `<comment>` elements. A reply is one more element before the
closing `-->`; the thread stays open (or resolved, as it was). The script never creates, resolves
or deletes a thread.
"""

# @implements_req SwRS-MDOKFSTUDIO-REVIEW-053
# @implements_req SwRS-MDOKFSTUDIO-REVIEW-080
# @implements_req SwRS-MDOKFSTUDIO-REVIEW-087

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import sys
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

MAX_COMMENTS = 200
MAX_BODY = 10000
ID = r"[A-Za-z0-9_-]{1,64}"
HEADER = re.compile(rf"^<!--[ \t]*COMMENT:({ID}):thread([ \t]+resolved)?[ \t]*$")
OPENING = re.compile(r'^<comment((?:[ \t]+[a-z]+="[^"<>]*")*)[ \t]*>$')
ATTRIBUTE = re.compile(r'([a-z]+)="([^"]*)"')
TARGET = re.compile(r'^<target((?:[ \t]+[a-z]+="[^"<>]*")*)[ \t]*>$')
FRAME = re.compile(r'<frame((?:\s+[a-z]+="[^"<>]*")*)\s*/>')
FRAME_NUMBER = re.compile(r"\d{1,9}(\.\d{1,2})?")
FRAME_KEYS = ("x", "y", "width", "height")
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
MARKER = re.compile(rf"<!--[ \t]*COMMENT:({ID}):(start|end)[ \t]*-->")
COMMENT_IDS = re.compile(r'\bid="(c_[0-9a-f]{8})"')


class Refusal(Exception):
    """A refusal: its message goes to stderr after `comment: `, the exit code is 1."""


@dataclass
class Message:
    id: str
    name: str
    date: str
    body: str


@dataclass
class Target:
    """The exact passage of a code block that a thread is about."""

    block: int
    start: str
    end: str
    text: str


@dataclass
class ImageTarget:
    """The frames of a picture that a thread is about."""

    image: int
    src: str | None
    frames: list[tuple[str, str, str, str]]


@dataclass
class DiagramTarget:
    """The element of a diagram that a thread is about."""

    diagram: int
    element: str
    names: dict[str, str]
    start: str
    end: str
    text: str


@dataclass
class Thread:
    id: str
    resolved: bool
    header: int
    closing: int | None
    messages: list[Message] = field(default_factory=list)
    target: Target | ImageTarget | DiagramTarget | None = None


def unescape(value: str) -> str:
    return value.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"').replace("&amp;", "&")


def escape(value: str) -> str:
    return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def read_source(path: str) -> str:
    try:
        return Path(path).read_bytes().decode("utf-8")
    except (OSError, UnicodeDecodeError) as error:
        raise Refusal(getattr(error, "strerror", None) or str(error)) from error


def split_lines(source: str) -> list[str]:
    """The lines of `source`, each with its line ending, so that joining them gives `source`."""
    return re.findall(r"[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+", source)


def bare(line: str) -> str:
    return line.rstrip("\r\n").rstrip(" \t")


def element_end(lines: list[str], start: int, closing: int, name: str) -> int | None:
    return next((i for i in range(start + 1, closing) if bare(lines[i]) == f"</{name}>"), None)


def element_body(lines: list[str], start: int, end: int) -> str:
    return unescape("\n".join(line.rstrip("\r\n") for line in lines[start + 1 : end]))


def image_target(attributes: dict[str, str], body: str) -> ImageTarget | None:
    """A `<target kind="image">` element: its rank, its address (none for an inline SVG) and its frames."""
    rank = attributes.get("image", "")
    frames = [dict(ATTRIBUTE.findall(match.group(1))) for match in FRAME.finditer(body)]
    if not rank.isdigit() or not frames or any(
        not FRAME_NUMBER.fullmatch(frame.get(key, "")) for frame in frames for key in FRAME_KEYS
    ):
        return None
    src = attributes.get("src")
    return ImageTarget(
        int(rank),
        None if src is None else unescape(src),
        [(frame["x"], frame["y"], frame["width"], frame["height"]) for frame in frames],
    )


def diagram_target(attributes: dict[str, str], body: str) -> DiagramTarget | None:
    """A `<target kind="diagram">` element: the diagram's rank, the element and where its source stands."""
    rank = attributes.get("diagram", "")
    element = attributes.get("element")
    if not rank.isdigit() or element not in ("box", "arrow", "subgraph"):
        return None
    names = {key: unescape(attributes[key]) for key in ("id", "from", "to") if key in attributes}
    return DiagramTarget(int(rank), element, names, attributes.get("start", ""), attributes.get("end", ""), body)


def parse_target(lines: list[str], header: int, closing: int) -> Target | ImageTarget | DiagramTarget | None:
    """The `<target>` element (kind `code`, `image` or `diagram`) before the messages, if the block holds one."""
    index = header + 1
    while index < closing and not OPENING.match(bare(lines[index])):
        match = TARGET.match(bare(lines[index]))
        if not match:
            index += 1
            continue
        end = element_end(lines, index, closing, "target")
        attributes = dict(ATTRIBUTE.findall(match.group(1)))
        if end is not None and attributes.get("kind") == "image":
            return image_target(attributes, element_body(lines, index, end))
        if end is not None and attributes.get("kind") == "diagram":
            return diagram_target(attributes, element_body(lines, index, end))
        block = attributes.get("block", "")
        if end is None or attributes.get("kind") != "code" or not block.isdigit():
            return None
        return Target(
            int(block), attributes.get("start", ""), attributes.get("end", ""), element_body(lines, index, end)
        )
    return None


def parse_messages(lines: list[str], header: int, closing: int) -> list[Message]:
    """The `<comment>` elements of a block. A `<target>` element is not a message and is skipped."""
    messages: list[Message] = []
    index = header + 1
    while index < closing:
        if TARGET.match(bare(lines[index])):
            target_end = element_end(lines, index, closing, "target")
            index = index + 1 if target_end is None else target_end + 1
            continue
        match = OPENING.match(bare(lines[index]))
        if not match:
            index += 1
            continue
        end = element_end(lines, index, closing, "comment")
        if end is None:
            break
        attributes = dict(ATTRIBUTE.findall(match.group(1)))
        messages.append(
            Message(
                attributes.get("id", ""),
                unescape(attributes.get("name", "")),
                unescape(attributes.get("date", "")),
                element_body(lines, index, end),
            )
        )
        index = end + 1
    return messages


def scan(lines: list[str]) -> tuple[list[Thread], list[bool]]:
    """The thread blocks outside fenced code, in file order, and which lines are outside a fence."""
    threads: list[Thread] = []
    outside = [True] * len(lines)
    fence: tuple[str, int] | None = None
    index = 0
    while index < len(lines):
        text = lines[index].rstrip("\r\n")
        if fence is not None:
            outside[index] = False
            match = FENCE.match(text)
            if match and match.group(1)[0] == fence[0] and len(match.group(1)) >= fence[1] and not match.group(2).strip():
                fence = None
            index += 1
            continue
        match = FENCE.match(text)
        if match and not (match.group(1)[0] == "`" and "`" in match.group(2)):
            fence = (match.group(1)[0], len(match.group(1)))
            outside[index] = False
            index += 1
            continue
        header = HEADER.match(bare(lines[index]))
        if header:
            closing = next((i for i in range(index + 1, len(lines)) if "-->" in lines[i]), None)
            if closing is not None and bare(lines[closing]) != "-->":
                closing = None
            thread = Thread(header.group(1), header.group(2) is not None, index, closing)
            if closing is not None:
                thread.messages = parse_messages(lines, index, closing)
                thread.target = parse_target(lines, index, closing)
            threads.append(thread)
            index = (closing if closing is not None else index) + 1
            continue
        index += 1
    return threads, outside


def passage(lines: list[str], outside: list[bool], thread_id: str) -> str:
    text = "".join(line for line, shown in zip(lines, outside) if shown)
    start = end = None
    for match in MARKER.finditer(text):
        if match.group(1) != thread_id:
            continue
        if match.group(2) == "start" and start is None:
            start = match.end()
        elif match.group(2) == "end" and start is not None and end is None and match.start() >= start:
            end = match.start()
    if start is None or end is None:
        return ""
    inner = MARKER.sub("", text[start:end])
    return re.sub(r"\s+", " ", inner).strip()[:200]


def number(written: str) -> int | float:
    return float(written) if "." in written else int(written)


def describe_target(target: Target | ImageTarget | DiagramTarget) -> dict:
    if isinstance(target, DiagramTarget):
        return {
            "kind": "diagram",
            "diagram": target.diagram,
            "element": target.element,
            **target.names,
            "start": target.start,
            "end": target.end,
            "text": target.text[:200],
        }
    if isinstance(target, ImageTarget):
        return {
            "kind": "image",
            "image": target.image,
            **({"picture": "svg"} if target.src is None else {"src": target.src}),
            "frames": [dict(zip(FRAME_KEYS, map(number, frame))) for frame in target.frames],
        }
    return {"block": target.block, "start": target.start, "end": target.end, "text": target.text[:200]}


def describe(path: str) -> list[dict]:
    lines = split_lines(read_source(path))
    threads, outside = scan(lines)
    return [
        {
            "id": thread.id,
            "state": "resolved" if thread.resolved else "open",
            "passage": passage(lines, outside, thread.id),
            **({"target": describe_target(thread.target)} if thread.target else {}),
            "messages": [
                {"id": m.id, "name": m.name, "date": m.date, "body": m.body} for m in thread.messages
            ],
        }
        for thread in threads
    ]


def print_target(target: dict) -> None:
    if target.get("kind") == "image":
        print(f"  target: image {target['image']}, {target.get('src', 'inline SVG')}")
        for frame in target["frames"]:
            print(f"    frame {' '.join(str(frame[key]) for key in FRAME_KEYS)}")
        return
    if target.get("kind") == "diagram":
        if target["element"] == "arrow":
            named = f"arrow {target.get('from', '?')} to {target.get('to', '?')}"
        else:
            named = f"{target['element']} {target.get('id', '')}".rstrip()
        print(f"  target: diagram {target['diagram']}, {named}, {target['start']} to {target['end']}")
    else:
        print(f"  target: block {target['block']}, {target['start']} to {target['end']}")
    for line in target["text"].split("\n"):
        print(f"    {line}")


def do_list(args: argparse.Namespace) -> int:
    threads = describe(args.file)
    if args.json:
        print(json.dumps(threads, ensure_ascii=False, indent=2))
        return 0
    for thread in threads:
        print(f"{thread['id']} {thread['state']}")
        print(f"  passage: {thread['passage']}")
        if "target" in thread:
            print_target(thread["target"])
        for message in thread["messages"]:
            print(f"  {message['id']} {message['name']} {message['date']}")
            for line in message["body"].split("\n"):
                print(f"    {line}")
    return 0


def clean_name(name: str) -> str:
    cleaned = re.sub(r"[\x00-\x1f\x7f]", " ", name)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or "Anonymous"


def now_utc() -> str:
    moment = datetime.now(timezone.utc)
    return moment.strftime("%Y-%m-%dT%H:%M:%S.") + f"{moment.microsecond // 1000:03d}Z"


def new_id(source: str) -> str:
    used = set(COMMENT_IDS.findall(source))
    while True:
        candidate = "c_" + secrets.token_hex(4)
        if candidate not in used:
            return candidate


def write_atomic(path: str, data: bytes) -> None:
    target = Path(path)
    handle, name = tempfile.mkstemp(dir=target.resolve().parent, prefix=".tmp-")
    try:
        with os.fdopen(handle, "wb") as out:
            out.write(data)
        try:
            os.chmod(name, target.stat().st_mode & 0o7777)
        except OSError:
            pass
        os.replace(name, target.resolve())
    except BaseException:
        Path(name).unlink(missing_ok=True)
        raise


def read_body(args: argparse.Namespace) -> str:
    if args.body is not None:
        return args.body
    try:
        if args.body_file == "-":
            return sys.stdin.buffer.read().decode("utf-8")
        return Path(args.body_file).read_bytes().decode("utf-8")
    except (OSError, UnicodeDecodeError) as error:
        raise Refusal(getattr(error, "strerror", None) or str(error)) from error


def do_reply(args: argparse.Namespace) -> int:
    source = read_source(args.file)
    body = read_body(args).rstrip("\r\n")
    if not body.strip():
        raise Refusal("the reply is empty")
    if len(body) > MAX_BODY:
        raise Refusal(f"a reply holds at most {MAX_BODY} characters")
    lines = split_lines(source)
    threads, _ = scan(lines)
    mine = [thread for thread in threads if thread.id == args.thread_id]
    if not mine:
        raise Refusal(f"no thread {args.thread_id} in {args.file}")
    if len(mine) > 1:
        raise Refusal(f"another thread block uses this ID: {args.thread_id}")
    thread = mine[0]
    if thread.closing is None:
        raise Refusal(f"the thread block {thread.id} is not closed")
    if len(thread.messages) >= MAX_COMMENTS:
        raise Refusal(f"A thread holds at most {MAX_COMMENTS} comments.")
    match = re.search(r"\r\n|\n|\r", source)
    eol = match.group(0) if match else "\n"
    comment_id = new_id(source)
    name = escape(clean_name(args.name)).replace('"', "&quot;")
    opening = f'<comment id="{comment_id}" name="{name}" date="{now_utc()}">'
    element = eol.join([opening, *re.split(r"\r\n?|\n", escape(body)), "</comment>"]) + eol
    lines.insert(thread.closing, element)
    write_atomic(args.file, "".join(lines).encode("utf-8"))
    print(f"replied: {thread.id} {comment_id}")
    return 0


def parse(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="comment.py", description=__doc__.split("\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    listing = commands.add_parser("list", help="list the review threads of a file")
    listing.add_argument("file", metavar="FILE")
    listing.add_argument("--json", action="store_true")
    reply = commands.add_parser("reply", help="reply in a thread")
    reply.add_argument("file", metavar="FILE")
    reply.add_argument("thread_id", metavar="THREAD_ID")
    reply.add_argument("--name", required=True)
    source = reply.add_mutually_exclusive_group(required=True)
    source.add_argument("--body")
    source.add_argument("--body-file", metavar="PATH")
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    args = parse(argv)
    try:
        return do_list(args) if args.command == "list" else do_reply(args)
    except Refusal as refusal:
        print(f"comment: {refusal}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
