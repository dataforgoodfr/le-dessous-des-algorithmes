import { useState } from "react";
import OnePageLayout from "../../templates/OnePageLayout";
import Header from "../../organisms/Header";
import Footer from "../../organisms/Footer";

const BLOCKS = [];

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