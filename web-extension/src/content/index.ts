export function getPageSnapshot(doc: Document, locationUrl: string): { title: string; url: string } {
  return {
    title: doc.title.trim(),
    url: locationUrl,
  };
}
