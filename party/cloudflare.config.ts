import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
	worker: {
		name: "sidequest-party",
		compatibilityDate: "2026-12-01",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "cloudflare/worker.mjs",
		workersDev: true,
		assets: {
			htmlHandling: "none",
			runWorkerFirst: [
				"/",
				"/party/*",
				"/live/*",
				"/api/*",
			],
		},
		env: {
			ASSETS: bindings.assets(),
		},
		exports: {
			PartyObject: exports.durableObject({
				storage: "sqlite",
			}),
		},
	},
});
