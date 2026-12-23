import { configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

configure({ asyncUtilTimeout: 10000 });

HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};

HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

HTMLElement.prototype.hidePopover = () => {};

afterEach(() => {
  vi.useRealTimers();
});
