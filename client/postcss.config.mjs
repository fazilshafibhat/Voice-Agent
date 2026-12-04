// Tailwind CSS v4 runs as a PostCSS plugin, which both Turbopack (dev) and
// Webpack (production build) pick up.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
