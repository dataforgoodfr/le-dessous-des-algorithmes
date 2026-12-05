import { useState } from "react";
import OnePageLayout from "../../templates/OnePageLayout";
import Header from "../../organisms/Header";
import Footer from "../../organisms/Footer";
import PlaceholderBlock from "../../organisms/PlaceholderBlock";

const BLOCKS = [
  () => <PlaceholderBlock id="comprendre" title="Comprendre" />,
  () => <PlaceholderBlock id="enjeux" title="Explorer les enjeux" />,
  () => <PlaceholderBlock id="a-propos" title="À propos" />,
];

export default function HomePage() {

  return (
    <OnePageLayout
      header={<Header />}
      footer={<Footer />}
    >
      {BLOCKS.map((Block, i) => <Block key={i} />)}
    </OnePageLayout>
  );
}