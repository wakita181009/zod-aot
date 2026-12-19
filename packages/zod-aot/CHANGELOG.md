# Changelog

## [0.22.0](https://github.com/wakita181009/zod-aot/compare/v0.21.9...v0.22.0) (2026-12-19)


### Features

* **cli:** add --lazy option for deferred validator initialization ([#331](https://github.com/wakita181009/zod-aot/issues/331)) ([fd8e907](https://github.com/wakita181009/zod-aot/commit/fd8e9075488bea156a9705e36dde62df3cb56c49))


### Bug Fixes

* skip a pipe's output schema once its input reports issues ([#315](https://github.com/wakita181009/zod-aot/issues/315)) ([d74bcdb](https://github.com/wakita181009/zod-aot/commit/d74bcdb5a03443dc34a68f104edf664921c1f203))

## [0.21.9](https://github.com/wakita181009/zod-aot/compare/v0.21.8...v0.21.9) (2026-12-05)


### Bug Fixes

* **cli:** reference plain Zod exports directly in --auto-discover output ([#318](https://github.com/wakita181009/zod-aot/issues/318)) ([1827157](https://github.com/wakita181009/zod-aot/commit/1827157013a998b2c83aeb9002670f0ef5934eb7))

## [0.21.8](https://github.com/wakita181009/zod-aot/compare/v0.21.7...v0.21.8) (2026-11-20)


### Bug Fixes

* **cli:** make generated TypeScript typecheck under strict with real export types ([#316](https://github.com/wakita181009/zod-aot/issues/316)) ([0261551](https://github.com/wakita181009/zod-aot/commit/026155169a321291952a9f03d1f0760c4369c205))

## [0.21.7](https://github.com/wakita181009/zod-aot/compare/v0.21.6...v0.21.7) (2026-11-15)


### Bug Fixes

* match Zod's tuple length and missing-item handling per version ([#314](https://github.com/wakita181009/zod-aot/issues/314)) ([697c111](https://github.com/wakita181009/zod-aot/commit/697c111ca5089904057fd0d5e9bf5c4fbb18db14))
* match Zod's unknown-key handling for compiled objects ([#228](https://github.com/wakita181009/zod-aot/issues/228)) ([#312](https://github.com/wakita181009/zod-aot/issues/312)) ([e06e13f](https://github.com/wakita181009/zod-aot/commit/e06e13f0ef9dc9d6fdabd84cd47d561eb9d9b295))

## [0.21.6](https://github.com/wakita181009/zod-aot/compare/v0.21.5...v0.21.6) (2026-11-15)


### Bug Fixes

* reject absent required keys that accept undefined on Zod &gt;= 4.4 ([#309](https://github.com/wakita181009/zod-aot/issues/309)) ([61db84c](https://github.com/wakita181009/zod-aot/commit/61db84cfcbd978026fae6373e0730a13cbe1a088))
* run a default wrapped in .optional() on undefined ([#311](https://github.com/wakita181009/zod-aot/issues/311)) ([f9b64ea](https://github.com/wakita181009/zod-aot/commit/f9b64ea678fdd99d8ee6a132f6d881500b80a01f))

## [0.21.5](https://github.com/wakita181009/zod-aot/compare/v0.21.4...v0.21.5) (2026-11-15)


### Bug Fixes

* stop recursive schemas from mutating the caller's input ([#292](https://github.com/wakita181009/zod-aot/issues/292)) ([22d9297](https://github.com/wakita181009/zod-aot/commit/22d929703f00a8c1655e18f4a03b60d822d16ebd))

## [0.21.4](https://github.com/wakita181009/zod-aot/compare/v0.21.3...v0.21.4) (2026-11-15)


### Bug Fixes

* emit plain JavaScript when the CLI output path is not TypeScript ([#291](https://github.com/wakita181009/zod-aot/issues/291)) ([c758539](https://github.com/wakita181009/zod-aot/commit/c75853933407c631fb5a4455b642b58ed7217bdc))
* fall back to Zod for exclusive unions (z.xor) ([#289](https://github.com/wakita181009/zod-aot/issues/289)) ([42d481a](https://github.com/wakita181009/zod-aot/commit/42d481a21d3f044bee9ddb4f1beffb2f2b2519b4))
* match Zod for fractional multipleOf, date fast path, and record input ([#288](https://github.com/wakita181009/zod-aot/issues/288)) ([1f854ee](https://github.com/wakita181009/zod-aot/commit/1f854ee9f7d8d69253ee2f91e9d588f0c57e22ca))
* never silently drop Zod checks during extraction ([#287](https://github.com/wakita181009/zod-aot/issues/287)) ([0d97e69](https://github.com/wakita181009/zod-aot/commit/0d97e69170712f79bf3d231a5768c8c56573f881))

## [0.21.3](https://github.com/wakita181009/zod-aot/compare/v0.21.2...v0.21.3) (2026-11-11)


### Bug Fixes

* **cli:** keep pre-converted .js import paths in CLI output; add webpack demo app ([#260](https://github.com/wakita181009/zod-aot/issues/260)) ([0b688ba](https://github.com/wakita181009/zod-aot/commit/0b688ba92e42baedf6688a57045e9e3f6e40d749))

## [0.21.2](https://github.com/wakita181009/zod-aot/compare/v0.21.1...v0.21.2) (2026-09-11)


### Bug Fixes

* propagate discriminatedUnion output when an option mutates ([#261](https://github.com/wakita181009/zod-aot/issues/261)) ([e8c2b1a](https://github.com/wakita181009/zod-aot/commit/e8c2b1a61c418c0774579e35bc761e5724c301d8))

## [0.21.1](https://github.com/wakita181009/zod-aot/compare/v0.21.0...v0.21.1) (2026-08-20)


### Bug Fixes

* **deps:** bump picomatch to ^4.0.5 and rebuild with TypeScript 7 ([#248](https://github.com/wakita181009/zod-aot/issues/248)) ([1056705](https://github.com/wakita181009/zod-aot/commit/1056705ed3f2d9f164642220ee37f97626586c42))

## [0.21.0](https://github.com/wakita181009/zod-aot/compare/v0.20.5...v0.21.0) (2026-07-20)


### Features

* **unplugin:** add rsbuild support ([#220](https://github.com/wakita181009/zod-aot/issues/220)) ([f0832f6](https://github.com/wakita181009/zod-aot/commit/f0832f6324ac6d303b465cd59446b7729cffa3bd))

## [0.20.5](https://github.com/wakita181009/zod-aot/compare/v0.20.4...v0.20.5) (2026-07-15)


### Bug Fixes

* handle enum discriminant in discriminatedUnion extraction ([#216](https://github.com/wakita181009/zod-aot/issues/216)) ([d2d3573](https://github.com/wakita181009/zod-aot/commit/d2d35734d7f3adae015a973635e954bcb2af1a9f))

## [0.20.4](https://github.com/wakita181009/zod-aot/compare/v0.20.3...v0.20.4) (2026-06-10)


### Bug Fixes

* resolve tsconfig paths inherited via extends against the declaring config ([#191](https://github.com/wakita181009/zod-aot/issues/191)) ([fe5d2ed](https://github.com/wakita181009/zod-aot/commit/fe5d2edcd79f5f118ebb53a8ed781949927e44ee))

## [0.20.3](https://github.com/wakita181009/zod-aot/compare/v0.20.2...v0.20.3) (2026-06-01)


### Bug Fixes

* **compat:** align discriminatedUnion options and tuple too_small with Zod latest ([#163](https://github.com/wakita181009/zod-aot/issues/163)) ([5f78d51](https://github.com/wakita181009/zod-aot/commit/5f78d5175786d1b68e44c41a41e2e02584e59866))

## [0.20.2](https://github.com/wakita181009/zod-aot/compare/v0.20.1...v0.20.2) (2026-05-05)


### Bug Fixes

* **unplugin:** add loadInclude to scope load hook to virtual module only ([0fac65b](https://github.com/wakita181009/zod-aot/commit/0fac65b61d9f0c2b1f6b621e99fad740abc827cf))

## [0.20.1](https://github.com/wakita181009/zod-aot/compare/v0.20.0...v0.20.1) (2026-04-28)


### Bug Fixes

* **unplugin:** enable lean mode for rspack and webpack via bare-specifier virtual module ([#152](https://github.com/wakita181009/zod-aot/issues/152)) ([b5bbaed](https://github.com/wakita181009/zod-aot/commit/b5bbaed4c916c843c8efd05eb2b9f581400a5678))

## [0.20.0](https://github.com/wakita181009/zod-aot/compare/v0.19.1...v0.20.0) (2026-04-27)


### Features

* shared runtime helpers and CompiledSchema API cleanup ([#146](https://github.com/wakita181009/zod-aot/issues/146)) ([3b2fef2](https://github.com/wakita181009/zod-aot/commit/3b2fef21b4e4e029bbd69291fee49713b9f6ba5d))

## [0.19.1](https://github.com/wakita181009/zod-aot/compare/v0.19.0...v0.19.1) (2026-04-20)


### Bug Fixes

* support --auto-discover flag in check and generate CLI commands ([#139](https://github.com/wakita181009/zod-aot/issues/139)) ([7c4112e](https://github.com/wakita181009/zod-aot/commit/7c4112e59885992cc0f7230fe59413e14898a1e6))

## [0.19.0](https://github.com/wakita181009/zod-aot/compare/v0.18.3...v0.19.0) (2026-04-14)


### Features

* add z.stringBool() and z.file() schema support ([#137](https://github.com/wakita181009/zod-aot/issues/137)) ([4f46059](https://github.com/wakita181009/zod-aot/commit/4f46059af62a8a237c57b668e3adc4e6489f3403))

## [0.18.3](https://github.com/wakita181009/zod-aot/compare/v0.18.2...v0.18.3) (2026-04-14)


### Bug Fixes

* add Fast Path support for catch schemas ([#135](https://github.com/wakita181009/zod-aot/issues/135)) ([0fe12c9](https://github.com/wakita181009/zod-aot/commit/0fe12c98f991a578cc2ece2241d397def49d499e))

## [0.18.2](https://github.com/wakita181009/zod-aot/compare/v0.18.1...v0.18.2) (2026-04-14)


### Bug Fixes

* correct default schema validation and pipeline test fbArr construction ([#131](https://github.com/wakita181009/zod-aot/issues/131)) ([033e46f](https://github.com/wakita181009/zod-aot/commit/033e46f90ace9d3bdb87a3dc557b17a3002367d3))

## [0.18.1](https://github.com/wakita181009/zod-aot/compare/v0.18.0...v0.18.1) (2026-04-14)


### Bug Fixes

* add Fast Path support for default schemas with runtime default value evaluation ([#127](https://github.com/wakita181009/zod-aot/issues/127)) ([60e10a2](https://github.com/wakita181009/zod-aot/commit/60e10a2551d7a069a7dd2e2664e73420cbd936b3))
* replace .every() closures with preamble for-loop helpers in Fast Path codegen ([#122](https://github.com/wakita181009/zod-aot/issues/122)) ([ac56fdf](https://github.com/wakita181009/zod-aot/commit/ac56fdf8ca8230f7615d0dc4d99fba086baa1b1c))

## [0.18.0](https://github.com/wakita181009/zod-aot/compare/v0.17.3...v0.18.0) (2026-04-06)


### Features

* expand Fast Path eligibility to date, set, map, and refine_effect ([#120](https://github.com/wakita181009/zod-aot/issues/120)) ([dc14190](https://github.com/wakita181009/zod-aot/commit/dc14190698a1a2da7a10d994a4beff5aafdb077f))

## [0.17.3](https://github.com/wakita181009/zod-aot/compare/v0.17.2...v0.17.3) (2026-04-06)


### Bug Fixes

* deduplicate regex preambles and skip redundant NaN/isFinite guards for integer formats ([#115](https://github.com/wakita181009/zod-aot/issues/115)) ([c4cb9c2](https://github.com/wakita181009/zod-aot/commit/c4cb9c239d859ccacb58ec2e46771cb59b830c45))

## [0.17.2](https://github.com/wakita181009/zod-aot/compare/v0.17.1...v0.17.2) (2026-04-03)


### Bug Fixes

* improve V8 JIT performance for generated validators ([#112](https://github.com/wakita181009/zod-aot/issues/112)) ([fdb3b71](https://github.com/wakita181009/zod-aot/commit/fdb3b71e8802d639aca602f15d6196ec7b6ed726))

## [0.17.1](https://github.com/wakita181009/zod-aot/compare/v0.17.0...v0.17.1) (2026-04-02)


### Bug Fixes

* add try/catch to coerce codegen for number, string, and date ([#110](https://github.com/wakita181009/zod-aot/issues/110)) ([61ab4af](https://github.com/wakita181009/zod-aot/commit/61ab4af49d6f26b5134818a9a1d4ca7b591c7aca))

## [0.17.0](https://github.com/wakita181009/zod-aot/compare/v0.16.3...v0.17.0) (2026-04-02)


### ⚠ BREAKING CHANGES

* `JSON.stringify(result.error)` output changes because ZodError marks `issues` as non-enumerable. Use `error.issues` directly instead of serializing the error object. This matches Zod's own behavior.

### Features

* return real ZodError from generated validators ([#108](https://github.com/wakita181009/zod-aot/issues/108)) ([f1eb4bf](https://github.com/wakita181009/zod-aot/commit/f1eb4bf14b7c411e559d1d27e1545a1f2a79d79c))

## [0.16.3](https://github.com/wakita181009/zod-aot/compare/v0.16.2...v0.16.3) (2026-04-02)


### Bug Fixes

* deduplicate unplugin transform for webpack multi-layer builds ([#105](https://github.com/wakita181009/zod-aot/issues/105)) ([9e4f295](https://github.com/wakita181009/zod-aot/commit/9e4f2958fd8ed75bde7f540362581e9ef793759f))

## [0.16.2](https://github.com/wakita181009/zod-aot/compare/v0.16.1...v0.16.2) (2026-04-02)


### Bug Fixes

* add try/finally to dispatch() visiting cleanup and remove hardcoded registry count ([7046fb1](https://github.com/wakita181009/zod-aot/commit/7046fb1d64c80afa0d342d05c0bb56e92b08b199))

## [0.16.1](https://github.com/wakita181009/zod-aot/compare/v0.16.0...v0.16.1) (2026-04-02)


### Bug Fixes

* add missing fallback case to hasMutation() check ([#102](https://github.com/wakita181009/zod-aot/issues/102)) ([69eefab](https://github.com/wakita181009/zod-aot/commit/69eefab7bcc7ca666461f8f3d56fc341230cee6d))

## [0.16.0](https://github.com/wakita181009/zod-aot/compare/v0.15.2...v0.16.0) (2026-04-02)


### Features

* compile zero-capture refine/transform effects and separate input/output in codegen ([#95](https://github.com/wakita181009/zod-aot/issues/95)) ([b202c98](https://github.com/wakita181009/zod-aot/commit/b202c98bc62d5cb553830d787c659f655dc3328c))

## [0.15.2](https://github.com/wakita181009/zod-aot/compare/v0.15.1...v0.15.2) (2026-04-02)


### Bug Fixes

* use glob matching for unplugin include/exclude options ([ac25982](https://github.com/wakita181009/zod-aot/commit/ac25982ead021ae71a85c519bc265a58642b12ef))

## [0.15.1](https://github.com/wakita181009/zod-aot/compare/v0.15.0...v0.15.1) (2026-04-01)


### Bug Fixes

* prevent input mutation in generated validators with coerce/default/catch ([2f0dd30](https://github.com/wakita181009/zod-aot/commit/2f0dd30ce00fe0d65606a71101028df250154414))

## [0.15.0](https://github.com/wakita181009/zod-aot/compare/v0.14.1...v0.15.0) (2026-03-30)


### Features

* support tsconfig path aliases and JSX in loader ([#91](https://github.com/wakita181009/zod-aot/issues/91)) ([3ecbc77](https://github.com/wakita181009/zod-aot/commit/3ecbc778e475c19b36b739db494e83c9ea65c0aa))

## [0.14.1](https://github.com/wakita181009/zod-aot/compare/v0.14.0...v0.14.1) (2026-03-29)


### Bug Fixes

* gracefully skip unloadable files in autoDiscover mode ([ac3861f](https://github.com/wakita181009/zod-aot/commit/ac3861fb38665b3b9d878a5821ef706426a67ade))

## [0.14.0](https://github.com/wakita181009/zod-aot/compare/v0.13.0...v0.14.0) (2026-03-29)


### Features

* add autoDiscover mode for zero-config Zod schema optimization ([#85](https://github.com/wakita181009/zod-aot/issues/85)) ([feab439](https://github.com/wakita181009/zod-aot/commit/feab439da6e7c517521a93764d92d5833edc2348))

## [0.13.0](https://github.com/wakita181009/zod-aot/compare/v0.12.0...v0.13.0) (2026-03-29)


### Features

* **check:** diagnostic tree view with coverage gates and JSON output ([#82](https://github.com/wakita181009/zod-aot/issues/82)) ([2acad95](https://github.com/wakita181009/zod-aot/commit/2acad9547d6aa67d5401aeb4a71da809e2909ee7))

## [0.12.0](https://github.com/wakita181009/zod-aot/compare/v0.11.0...v0.12.0) (2026-03-28)


### Features

* add two-phase validation with Fast Path boolean expression chain ([#79](https://github.com/wakita181009/zod-aot/issues/79)) ([f20c1dc](https://github.com/wakita181009/zod-aot/commit/f20c1dcc880b1e76092d03a22e3950c1f3a2b722))

## [0.11.0](https://github.com/wakita181009/zod-aot/compare/v0.10.0...v0.11.0) (2026-03-28)


### Features

* add template literal, catch, and coerce schema compilation ([#76](https://github.com/wakita181009/zod-aot/issues/76)) ([d9b0b4b](https://github.com/wakita181009/zod-aot/commit/d9b0b4bfbf47d42e13e7ace5a84b6bfab37b39e5))

## [0.10.0](https://github.com/wakita181009/zod-aot/compare/v0.9.2...v0.10.0) (2026-03-28)


### Features

* add int32, uint32, float32, float64 number format validation ([#74](https://github.com/wakita181009/zod-aot/issues/74)) ([45a4d72](https://github.com/wakita181009/zod-aot/commit/45a4d72dbb5621d4fd8b52201df24ab5460c8103))

## [0.9.2](https://github.com/wakita181009/zod-aot/compare/v0.9.1...v0.9.2) (2026-03-28)


### Bug Fixes

* replace tsx with jiti for reliable TypeScript loading on Node 24 ([#72](https://github.com/wakita181009/zod-aot/issues/72)) ([191f782](https://github.com/wakita181009/zod-aot/commit/191f78287e8a5cea31b6cfde7951b15baaa98533))

## [0.9.1](https://github.com/wakita181009/zod-aot/compare/v0.9.0...v0.9.1) (2026-03-27)


### Bug Fixes

* resolve #src/* type declarations to dist/ instead of unpublished src/ ([0d92d81](https://github.com/wakita181009/zod-aot/commit/0d92d81f3d19c0533e6872bd167f85bf856cbb0c)), closes [#68](https://github.com/wakita181009/zod-aot/issues/68)

## [0.9.0](https://github.com/wakita181009/zod-aot/compare/v0.8.0...v0.9.0) (2026-03-24)


### Features

* add support for symbol, void, nan, and never types ([#65](https://github.com/wakita181009/zod-aot/issues/65)) ([c803f88](https://github.com/wakita181009/zod-aot/commit/c803f8857fb24ef57a9af89152eaed4fdda7693e))

## [0.8.0](https://github.com/wakita181009/zod-aot/compare/v0.7.3...v0.8.0) (2026-03-24)


### Features

* add rspack support via unplugin ([#63](https://github.com/wakita181009/zod-aot/issues/63)) ([cbc2273](https://github.com/wakita181009/zod-aot/commit/cbc22738beaf94637faa08a1cc5d90f81a23840e))

## [0.7.3](https://github.com/wakita181009/zod-aot/compare/v0.7.2...v0.7.3) (2026-03-23)


### Bug Fixes

* use native type stripping on Node.js 22+ instead of tsx ([#58](https://github.com/wakita181009/zod-aot/issues/58)) ([5fbb87d](https://github.com/wakita181009/zod-aot/commit/5fbb87df74c9585c9f031d3aa322d170a27431ff)), closes [#54](https://github.com/wakita181009/zod-aot/issues/54)

## [0.7.2](https://github.com/wakita181009/zod-aot/compare/v0.7.1...v0.7.2) (2026-03-23)


### Bug Fixes

* wrap record key errors in invalid_key issue to match Zod behavior ([#55](https://github.com/wakita181009/zod-aot/issues/55)) ([ba8e9e6](https://github.com/wakita181009/zod-aot/commit/ba8e9e603b6d45f764236f3db85e75ae9add4c79))

## [0.7.1](https://github.com/wakita181009/zod-aot/compare/v0.7.0...v0.7.1) (2026-03-22)


### Chore

* update docs to remove 'is()' method references ([d14af20](https://github.com/wakita181009/zod-aot/commit/d14af2077b31779fcf865fa5589f6a667f6b3bcf))

## [0.7.0](https://github.com/wakita181009/zod-aot/compare/v0.6.0...v0.7.0) (2026-03-22)


### ⚠ BREAKING CHANGES

* `CompiledSchema.is()` has been removed. Use the underlying Zod schema's `is()` method instead.

### Features

* remove `is()` method from CompiledSchema ([#51](https://github.com/wakita181009/zod-aot/issues/51)) ([898ee5a](https://github.com/wakita181009/zod-aot/commit/898ee5a0cc5a5ba205ed4cd05ab44ed57462afc4))

## [0.6.0](https://github.com/wakita181009/zod-aot/compare/v0.5.1...v0.6.0) (2026-03-19)


### Features

* add Bun build plugin support (zod-aot/bun) ([#22](https://github.com/wakita181009/zod-aot/issues/22)) ([aa6b3e0](https://github.com/wakita181009/zod-aot/commit/aa6b3e0463d29bc938f1eb458c96afcd6fe80cdc))
* add Next.js 16 + webpack demo app and fix ESM/CJS interop in discovery ([e1839a1](https://github.com/wakita181009/zod-aot/commit/e1839a1ff827a14d4c993c069390687c7843c5af))
* add partial support for z.lazy() schemas with cycle detection ([e361eea](https://github.com/wakita181009/zod-aot/commit/e361eeae5a374f7e9d25d78bb443d3256adfb3c8))
* add Rolldown unplugin support  ([#26](https://github.com/wakita181009/zod-aot/issues/26)) ([48a3060](https://github.com/wakita181009/zod-aot/commit/48a30605c63ca431aa2e02511be5058b9fd204c7))
* align error output with Zod v4 using localeError for message generation ([7c00a46](https://github.com/wakita181009/zod-aot/commit/7c00a46a98bbbb1d65ea43f1132da7f450cbeabc))
* inject __msg (localeError) in CLI emitter, unplugin, and benchmark ([7c0036f](https://github.com/wakita181009/zod-aot/commit/7c0036f0b93eac8db7685e2b87b74c3605c21a69))
* optimize recursive schema validation with self-recursive codegen ([#40](https://github.com/wakita181009/zod-aot/issues/40)) ([ca006cc](https://github.com/wakita181009/zod-aot/commit/ca006cccc3cfbc45b47e9d78111413a585e7f8b2))
* remove internals subpath export and update docs for v0.5.x ([#46](https://github.com/wakita181009/zod-aot/issues/46)) ([253b496](https://github.com/wakita181009/zod-aot/commit/253b49603a77d9a9160bc9ce25741d24ad7a65e6))
* support includes/startsWith/endsWith string checks ([#35](https://github.com/wakita181009/zod-aot/issues/35)) ([84b98d7](https://github.com/wakita181009/zod-aot/commit/84b98d7c2463d54149a5325f0056dfabf763526b))
* Zod-compatible CompiledSchema with improved compile() type ([#28](https://github.com/wakita181009/zod-aot/issues/28)) ([bc92a01](https://github.com/wakita181009/zod-aot/commit/bc92a017f4f48cf41f05c72a6da6a1b9f89f1d3d))


### Bug Fixes

* add Zod v3 to benchmarks for 5-way comparison ([#42](https://github.com/wakita181009/zod-aot/issues/42)) ([220f906](https://github.com/wakita181009/zod-aot/commit/220f906fafd09fec1551be37d202641c75781420))
* improve Zod v4.0-4.3 cross-version compat in error tests ([ce8bd3d](https://github.com/wakita181009/zod-aot/commit/ce8bd3d125c22e97024d83289b1b09bf5ba4e0bb))
* move trailing \n outside emit() in nullable generator ([#14](https://github.com/wakita181009/zod-aot/issues/14)) ([020f62c](https://github.com/wakita181009/zod-aot/commit/020f62cfd8bcefba4bdd88eec2557a1b16ddd148))
* remove unplugin re-export from main entry point ([#31](https://github.com/wakita181009/zod-aot/issues/31)) ([634108b](https://github.com/wakita181009/zod-aot/commit/634108b7ea3bd16465cf023d758220df8d9f47c0))
* restructure benchmarks with 4-way comparison ([#37](https://github.com/wakita181009/zod-aot/issues/37)) ([e31017f](https://github.com/wakita181009/zod-aot/commit/e31017fe70c730a7a6b523ff71802b32318edd02))
* strip trailing comma from inline compile() argument in unplugin transform ([#33](https://github.com/wakita181009/zod-aot/issues/33)) ([a16017f](https://github.com/wakita181009/zod-aot/commit/a16017f4df14c0f3d22ee1e861de0b5b2f2f28f5))
* update compat.mjs for internals subpath and __msg injection ([a21b28b](https://github.com/wakita181009/zod-aot/commit/a21b28b072c35fb50e80d83b67fb331437c98c91))

## [0.5.1](https://github.com/wakita181009/zod-aot/compare/v0.5.0...v0.5.1) (2026-03-19)


### Bug Fixes

* add Zod v3 to benchmarks for 5-way comparison ([#42](https://github.com/wakita181009/zod-aot/issues/42)) ([220f906](https://github.com/wakita181009/zod-aot/commit/220f906fafd09fec1551be37d202641c75781420))

## [0.5.0](https://github.com/wakita181009/zod-aot/compare/v0.4.1...v0.5.0) (2026-03-19)


### Features

* optimize recursive schema validation with self-recursive codegen ([#40](https://github.com/wakita181009/zod-aot/issues/40)) ([ca006cc](https://github.com/wakita181009/zod-aot/commit/ca006cccc3cfbc45b47e9d78111413a585e7f8b2))

## [0.4.1](https://github.com/wakita181009/zod-aot/compare/v0.4.0...v0.4.1) (2026-03-19)


### Bug Fixes

* restructure benchmarks with 4-way comparison ([#37](https://github.com/wakita181009/zod-aot/issues/37)) ([e31017f](https://github.com/wakita181009/zod-aot/commit/e31017fe70c730a7a6b523ff71802b32318edd02))

## [0.4.0](https://github.com/wakita181009/zod-aot/compare/v0.3.2...v0.4.0) (2026-03-17)


### Features

* support includes/startsWith/endsWith string checks ([#35](https://github.com/wakita181009/zod-aot/issues/35)) ([84b98d7](https://github.com/wakita181009/zod-aot/commit/84b98d7c2463d54149a5325f0056dfabf763526b))

## [0.3.2](https://github.com/wakita181009/zod-aot/compare/v0.3.1...v0.3.2) (2026-03-17)


### Bug Fixes

* strip trailing comma from inline compile() argument in unplugin transform ([#33](https://github.com/wakita181009/zod-aot/issues/33)) ([a16017f](https://github.com/wakita181009/zod-aot/commit/a16017f4df14c0f3d22ee1e861de0b5b2f2f28f5))

## [0.3.1](https://github.com/wakita181009/zod-aot/compare/v0.3.0...v0.3.1) (2026-03-17)


### Bug Fixes

* remove unplugin re-export from main entry point ([#31](https://github.com/wakita181009/zod-aot/issues/31)) ([634108b](https://github.com/wakita181009/zod-aot/commit/634108b7ea3bd16465cf023d758220df8d9f47c0))

## [0.3.0](https://github.com/wakita181009/zod-aot/compare/v0.2.0...v0.3.0) (2026-03-17)


### Features

* Zod-compatible CompiledSchema with improved compile() type ([#28](https://github.com/wakita181009/zod-aot/issues/28)) ([bc92a01](https://github.com/wakita181009/zod-aot/commit/bc92a017f4f48cf41f05c72a6da6a1b9f89f1d3d))

## [0.2.0](https://github.com/wakita181009/zod-aot/compare/v0.1.0...v0.2.0) (2026-03-16)


### Features

* add Rolldown unplugin support  ([#26](https://github.com/wakita181009/zod-aot/issues/26)) ([48a3060](https://github.com/wakita181009/zod-aot/commit/48a30605c63ca431aa2e02511be5058b9fd204c7))

## [0.1.0](https://github.com/wakita181009/zod-aot/compare/v0.0.19...v0.1.0) (2026-03-16)


### Features

* add Bun build plugin support (zod-aot/bun) ([#22](https://github.com/wakita181009/zod-aot/issues/22)) ([aa6b3e0](https://github.com/wakita181009/zod-aot/commit/aa6b3e0463d29bc938f1eb458c96afcd6fe80cdc))

## [0.0.19](https://github.com/wakita181009/zod-aot/compare/zod-aot-v0.0.18...zod-aot-v0.0.19) (2026-03-16)


### Features

* add Next.js 16 + webpack demo app and fix ESM/CJS interop in discovery ([e1839a1](https://github.com/wakita181009/zod-aot/commit/e1839a1ff827a14d4c993c069390687c7843c5af))
* add partial support for z.lazy() schemas with cycle detection ([e361eea](https://github.com/wakita181009/zod-aot/commit/e361eeae5a374f7e9d25d78bb443d3256adfb3c8))
* align error output with Zod v4 using localeError for message generation ([7c00a46](https://github.com/wakita181009/zod-aot/commit/7c00a46a98bbbb1d65ea43f1132da7f450cbeabc))
* inject __msg (localeError) in CLI emitter, unplugin, and benchmark ([7c0036f](https://github.com/wakita181009/zod-aot/commit/7c0036f0b93eac8db7685e2b87b74c3605c21a69))


### Bug Fixes

* improve Zod v4.0-4.3 cross-version compat in error tests ([ce8bd3d](https://github.com/wakita181009/zod-aot/commit/ce8bd3d125c22e97024d83289b1b09bf5ba4e0bb))
* move trailing \n outside emit() in nullable generator ([#14](https://github.com/wakita181009/zod-aot/issues/14)) ([020f62c](https://github.com/wakita181009/zod-aot/commit/020f62cfd8bcefba4bdd88eec2557a1b16ddd148))
* update compat.mjs for internals subpath and __msg injection ([a21b28b](https://github.com/wakita181009/zod-aot/commit/a21b28b072c35fb50e80d83b67fb331437c98c91))
