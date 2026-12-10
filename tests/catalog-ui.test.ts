import { expect, test, vi } from "vitest";
import { CatalogStore } from "../ui/catalog-store";
const page = (next_page: number | null = null) => ({
  structuredContent: { data: { listings: [], next_page } },
});
test("new searches supersede older responses and reset page data", async () => {
  let finish: (value: unknown) => void = () => {};
  const call = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(page(3));
  const store = new CatalogStore(call);
  const older = store.list({ query: "old" });
  await store.list({ query: "new", page: 2 });
  finish(page());
  await older;
  expect(store.getSnapshot().request.query).toBe("new");
  expect(store.getSnapshot().data?.next_page).toBe(3);
  expect(call.mock.calls[1]).toEqual([
    "list_games",
    { query: "new", page: 2, page_size: 20, owned_only: false },
  ]);
});
test("failed reads clear stale data and can recover on retry", async () => {
  const call = vi
    .fn()
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce({ isError: true })
    .mockResolvedValueOnce(page());
  const store = new CatalogStore(call);
  await store.list({});
  await store.list({});
  expect(store.getSnapshot().data).toBeNull();
  expect(store.getSnapshot().error).toContain("Try again");
  await store.list({});
  expect(store.getSnapshot().error).toBeNull();
});
test("closing details prevents a late failure from reopening the dialog", async () => {
  let finish: (value: unknown) => void = () => {};
  const store = new CatalogStore(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const loading = store.openDetails("00000000-0000-4000-8000-000000000001");
  store.closeDetails();
  finish({ isError: true });
  await loading;
  expect(store.getSnapshot().detailError).toBeNull();
  expect(store.getSnapshot().detailLoading).toBe(false);
});
test("host-delivered results supersede an in-flight UI search", async () => {
  let finish: (value: unknown) => void = () => {};
  const store = new CatalogStore(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const loading = store.list({ query: "old" });
  store.receive({ query: "host" }, page(2));
  finish(page());
  await loading;
  expect(store.getSnapshot().request.query).toBe("host");
  expect(store.getSnapshot().data?.next_page).toBe(2);
});

test("owner filtering survives sign-in and ordinary errors keep retry available", async () => {
  const signIn = 'https://sidequest.example/creator/sign-in';
  const call = vi.fn().mockResolvedValueOnce({isError:true,_meta:{'sidequest/sign-in':signIn}}).mockResolvedValueOnce(page());
  const store = new CatalogStore(call);
  await store.list({owned_only:true});
  expect(store.getSnapshot().signInUrl).toBe(signIn);
  await store.list({owned_only:true});
  expect(call.mock.calls[1][1].owned_only).toBe(true);
  expect(store.getSnapshot().signInUrl).toBeNull();
  store.receive({owned_only:true},{isError:true});
  expect(store.getSnapshot().signInUrl).toBeNull();
  expect(store.getSnapshot().error).toContain("Try again");
});
