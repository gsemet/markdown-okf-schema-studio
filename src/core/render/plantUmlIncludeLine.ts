/**
 * The line that includes a file, as the JAR walk and the reading of the elements of a diagram both
 * tell it apart: one pattern, so that the two agree on what an include is.
 *
 * Pure module with no host API.
 */

// As PlantUML reads it, no space is needed after the word (`!include../x.puml`), and a longer word
// (`!includedef`, `!includefoo`) is another directive.
export const PLANTUML_INCLUDE_LINE = /^\s*!(include(?:url|_many|_once|sub)?|import)\b(.*)$/isu;
