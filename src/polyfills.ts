import { installLegacyPolyfills } from './utils/polyfills';

// Execute legacy browser polyfills immediately before App, React, or pdf.js load.
installLegacyPolyfills();
