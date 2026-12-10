import { expect, test, vi } from "vitest";
import { GameDetails } from "../ui/game-details";
import { CatalogStore } from "../ui/catalog-store";

vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useRef: <T,>(current: T) => ({ current }),
}));
vi.mock("../ui/artwork", () => ({ Artwork: () => null }));

function dialog() {
  const onClose = vi.fn();
  const element = {
    open: true,
    close: vi.fn(),
    getBoundingClientRect: () => ({ left: 100, top: 100, right: 400, bottom: 400 }),
  };
  const view = GameDetails({ state: new CatalogStore(async () => {}).getSnapshot(), onClose, onPlay: vi.fn() });
  view.props.ref(element);
  const event = (x: number, y: number, target: object = element) => ({
    target, currentTarget: element, clientX: x, clientY: y, isPrimary: true, button: 0,
  });
  return { element, props: view.props, event, onClose };
}

test("backdrop clicks close the native dialog through its existing close lifecycle", () => {
  const { element, props, event, onClose } = dialog();
  props.onPointerDown(event(50, 50));
  props.onClick(event(50, 50));
  expect(element.close).toHaveBeenCalledOnce();
  expect(props.onClose).toBe(onClose);
  props.onClose();
  expect(onClose).toHaveBeenCalledOnce();
});

test("padding, child controls, and drags across the boundary do not dismiss", () => {
  const { element, props, event } = dialog();
  for (const [start, end] of [
    [event(120, 120), event(120, 120)],
    [event(120, 120, {}), event(120, 120, {})],
    [event(120, 120), event(50, 50)],
    [event(50, 50), event(120, 120)],
  ]) {
    props.onPointerDown(start);
    props.onClick(end);
  }
  expect(element.close).not.toHaveBeenCalled();
});

test("cancelled presses and clicks without a primary backdrop press do not dismiss", () => {
  const { element, props, event } = dialog();
  props.onClick(event(50, 50));
  props.onPointerDown(event(50, 50));
  props.onPointerCancel();
  props.onClick(event(50, 50));
  props.onPointerDown({ ...event(50, 50), button: 2 });
  props.onClick(event(50, 50));
  props.onPointerDown({ ...event(50, 50), isPrimary: false });
  props.onClick(event(50, 50));
  expect(element.close).not.toHaveBeenCalled();
});
