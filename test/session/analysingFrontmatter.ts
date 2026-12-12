/**
 * The frontmatter controller of a `showPreview` fixture: its analysis (and the cache that shares it)
 * is the real one, what it records in the session is not.
 */
import { FrontmatterController } from "../../src/session/features/frontmatter";

/** A controller over `manager` (which gives it the host's schema files) whose `setState` does nothing. */
export function analysingFrontmatter(manager: object): FrontmatterController {
  return Object.assign(new FrontmatterController(manager as never), { setState: () => undefined });
}
