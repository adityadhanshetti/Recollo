import { Download } from "./Download";
import { Features } from "./Features";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { Looks } from "./Looks";
import { Privacy } from "./Privacy";
import { Shortcuts } from "./Shortcuts";
import { Sorting } from "./Sorting";
import { Story } from "./Story";

export function Site() {
  return (
    <div id="top">
      <Header />
      <main>
        <Hero />
        <Story />
        <Sorting />
        <Features />
        <Looks />
        <Privacy />
        <Shortcuts />
        <Download />
      </main>
      <Footer />
    </div>
  );
}
