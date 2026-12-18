import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => cleanup());

// jsdom kennt elementFromPoint nicht; Tests ersetzen es bei Bedarf per spyOn.
if (typeof document !== "undefined" && !document.elementFromPoint) document.elementFromPoint = () => null;

// Adresse zwischen Tests zurücksetzen (Reiter/Ansicht stehen in ?r=…)
afterEach(() => history.replaceState(null, "", "/"));

// Unter Last (viele parallele Testdateien) dauert das erste Rendern länger als die Standard-Sekunde
import { configure } from "@testing-library/react";
configure({ asyncUtilTimeout: 10000 });

// Gemerkter Sammlungsstand (Schnellstart) darf nicht in den nächsten Test durchsickern
afterEach(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("illudex.stand.")) localStorage.removeItem(k); });
