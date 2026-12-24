// Stylesheets are bundled as text: `import css from '#up/host.css' with { type: 'text' }`.
declare module '*.css' { const text: string; export default text; }
