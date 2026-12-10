import { App, type McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import { CatalogStore } from "./catalog-store";
import { listSchema, type ListRequest } from "../src/listing-input";
function applyContext(context: Partial<McpUiHostContext>) {
  if (context.theme) document.documentElement.dataset.theme = context.theme;
  const insets = context.safeAreaInsets;
  if (insets)
    for (const [edge, value] of Object.entries(insets))
      document.documentElement.style.setProperty(
        `--safe-${edge}`,
        `${value}px`,
      );
}
export async function connectHost(render: (store: CatalogStore) => void) {
  const app = new App(
    { name: "Sidequest", version: "0.1.0" },
    { availableDisplayModes: ["inline", "fullscreen"] },
  );
  const store = new CatalogStore((name, args) =>
    app.callServerTool({ name, arguments: args }),
    url => { void app.openLink({url}); },
  );
  let request: ListRequest = {};
  app.ontoolinput = (params) => {
    request = listSchema.parse(params.arguments ?? {});
  };
  app.ontoolresult = (result) => {
    store.receive(request, result);
  };
  app.onhostcontextchanged = applyContext;
  render(store);
  await app.connect();
  applyContext(app.getHostContext() ?? {});
}
