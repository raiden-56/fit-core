import '@testing-library/jest-dom/vitest';

// jsdom lacks these browser APIs used by framer-motion / recharts.
class IO { observe() {} unobserve() {} disconnect() {} }
globalThis.IntersectionObserver = globalThis.IntersectionObserver || IO;
globalThis.ResizeObserver = globalThis.ResizeObserver || IO;
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
