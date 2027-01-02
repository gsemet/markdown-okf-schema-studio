/**
 * The stylesheet rules of the diagrams of registered kinds (`render/diagramFigures.ts` writes the
 * markup, `page/modules/diagramRuntime.ts` draws it): one drawn image, the source panel and the
 * error in place, shared by every kind. Imports nothing; the diagram directive plug-in places it in
 * the theme sheet.
 */
export const DIAGRAM_STYLES = `/* Diagrams of registered kinds: one drawn image, the source and the error in place. */
#sphinx-myst-preview-content .myst-diagram {
  min-height: 1.5em;
  overflow-x: auto;
  font-family: var(--studio-editor-font-family, monospace);
  text-align: start;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content a.myst-diagram-file {
  display: block;
  color: inherit;
  text-decoration: none;
}

#sphinx-myst-preview-content :is(.myst-diagram-image, .myst-diagram > svg) {
  display: block;
  max-width: 100%;
  height: auto;
  margin-inline: auto;
}

/* A floating figure takes the requested width itself, and its drawing fills it. */
#sphinx-myst-preview-content figure.myst-diagram-figure:is(.align-left, .align-right) .myst-diagram :is(img, svg)[data-okf-width] {
  width: 100%;
  height: auto;
}

#sphinx-myst-preview-content details.myst-diagram-source {
  display: none;
  margin-top: 0.75em;
  text-align: start;
}

#sphinx-myst-preview-content .myst-diagram-source summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
  font-size: 0.9em;
}

/* The source panel shows only when the diagram is not drawn: its render state says so, in the preview
   and in the export, which copies the state. A file diagram's state is inside the link before it. */
#sphinx-myst-preview-content .myst-diagram:is([data-render-state="error"], [data-render-state="unavailable"]) ~ details.myst-diagram-source,
#sphinx-myst-preview-content a.myst-diagram-file:has(> .myst-diagram:is([data-render-state="error"], [data-render-state="unavailable"])) ~ details.myst-diagram-source {
  display: block;
}

#sphinx-myst-preview-content .myst-diagram-error {
  color: var(--studio-errorForeground, #f14c4c);
  text-align: start;
}

#sphinx-myst-preview-content .myst-diagram-error > p {
  margin: 0 0 0.25em;
  font-style: italic;
}

#sphinx-myst-preview-content .myst-diagram-error-details {
  margin-bottom: 0.5em;
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-diagram-error-details summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
}

#sphinx-myst-preview-content .myst-diagram-error-details pre {
  margin: 0.4em 0 0;
  padding: 0.5em 0.75em;
  overflow-x: auto;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 4px;
  background: var(--studio-textCodeBlock-background);
  color: var(--studio-editor-foreground);
  font-family: var(--studio-editor-font-family, monospace);
  font-style: normal;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .myst-diagram-file-message {
  color: var(--studio-errorForeground, #f14c4c);
  font-style: italic;
}

/* The field over a box or an arrow of a diagram whose text is edited, outside the content. */
[data-okf-diagram-text] {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  /* Over the floating toolbar (1100): the field stands on its label, wherever that is. */
  z-index: 1101;
}

[data-okf-diagram-text-field] {
  position: absolute;
  box-sizing: border-box;
}

[data-okf-diagram-text-field] > textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin: 0;
  padding: 0 4px;
  border: 0;
  outline: 1px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 0;
  box-shadow: none;
  resize: none;
  background: var(--studio-editor-background, Canvas);
  color: var(--studio-editor-foreground, CanvasText);
  font: inherit;
  text-align: center;
}
[data-okf-diagram-text-mirror] {
  position: absolute;
  top: 0;
  left: 0;
  display: none;
  box-sizing: border-box;
  padding: 0 4px;
  visibility: hidden;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  text-align: center;
}
[data-okf-diagram-text-reason] {
  position: absolute;
  box-sizing: border-box;
  width: max-content;
  max-width: 280px;
  padding: 3px 6px;
  border: 1px solid var(--studio-inputValidation-errorBorder, #be1100);
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Field));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground, FieldText));
  font-size: 0.9em;
}

[data-okf-diagram-text-reason][hidden] {
  display: none;
}
`;
