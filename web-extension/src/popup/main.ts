function initPopup(): void {
  const statusElement = document.querySelector<HTMLParagraphElement>('#status');

  if (statusElement !== null) {
    statusElement.textContent = 'Extension ready.';
  }
}

initPopup();
