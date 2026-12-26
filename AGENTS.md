# Pyth Hermes for TradeJS

Keep this plugin in its own public TradeJS-Dev repository. Work on a clean, current branch and preserve unrelated edits. Write commit messages in English.

- Use Node.js 24 and Yarn 4. Run `yarn install --immutable`, `yarn prettify` and `yarn checks` before a release. Keep tests offline and deterministic.
- Maintain the GitHub description and homepage, package metadata, both README files and the bilingual `tradejsMarketplace` object together. Keep TradeJS peers and development ranges identical.
- The release workflow publishes a beta from main and promotes verified builds on schedule or manual dispatch. Use TradeJS-Workflows at v1 and the scoped NPM_TOKEN. Never commit credentials.
- Verify the stable npm download from a clean consumer and check https://tradejs.dev/marketplace/pyth-hermes in both languages. The site reads the stable npm metadata automatically.
