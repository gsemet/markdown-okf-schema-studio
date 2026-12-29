import * as path from "./hostPath";

/**
 * True when `candidate` is `root` or below it, as the paths are written (no symbolic link is
 * resolved). Only a `..` segment or another drive leaves the root: a file or folder whose name
 * starts with two dots, such as `..drafts`, is below it.
 */
export function isWithin(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
