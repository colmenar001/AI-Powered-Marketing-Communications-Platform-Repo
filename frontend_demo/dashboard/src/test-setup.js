import '@testing-library/jest-dom/vitest';

// jsdom has no layout, so these browser functions do nothing there.
Element.prototype.scrollIntoView = () => {};
window.scrollTo = () => {};
