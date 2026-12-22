import { useState } from "react";
import { Icon } from "./Common";

export function ThemeToggle() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark");
  const label = dark ? "Włącz jasny motyw" : "Włącz ciemny motyw";

  function toggle() {
    const theme = dark ? "light" : "dark";

    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
    setDark(!dark);
  }

  return (
    <button className="icon theme" aria-label={label} title={label} onClick={toggle}>
      <Icon path="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" off={dark} />
      <Icon path="M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" off={!dark} />
    </button>
  );
}
