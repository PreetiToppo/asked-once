const path = require('path');
const ts = require(process.argv[2] || 'typescript');

const root = path.resolve(__dirname, '..');
const files = ['issue-panel.jsx', 'inbox.jsx', 'project-page.jsx', 'shared.jsx'].map((f) => path.join(root, 'src', 'frontend', f));

const program = ts.createProgram(files, {
  allowJs: true,
  checkJs: true,
  noEmit: true,
  jsx: ts.JsxEmit.React,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
  esModuleInterop: true,
  allowImportingTsExtensions: true,
  skipLibCheck: true,
  strict: false,
  baseUrl: root,
  typeRoots: [path.join(root, 'node_modules', '@types')]
});

const diags = ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.includes(`${path.sep}src${path.sep}`) || (d.file && d.file.fileName.includes('/src/')));
for (const d of diags) {
  const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
  console.log(`${path.relative(root, d.file.fileName)}:${line + 1}:${character + 1} ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
}
console.log(diags.length ? `${diags.length} problem(s)` : 'UI type check passed');
process.exit(diags.length ? 1 : 0);
