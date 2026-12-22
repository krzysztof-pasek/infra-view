import { configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

configure({ asyncUtilTimeout: 10000 });

const openers = new WeakMap<HTMLDialogElement, Element | null>();

HTMLDialogElement.prototype.showModal = function () {
  openers.set(this, document.activeElement);
  this.open = true;
};

HTMLDialogElement.prototype.close = function () {
  const opener = openers.get(this);

  this.open = false;

  if (opener instanceof HTMLElement) {
    opener.focus();
  }
};

HTMLElement.prototype.hidePopover = () => {};

afterEach(() => {
  vi.useRealTimers();
});
