import { useState } from "react";
import OnePageLayout from "../../templates/OnePageLayout";
import Header from "../../organisms/Header";
import Footer from "../../organisms/Footer";
import { siteName, navigation, footer } from "../../../content/site";

const BLOCKS = [
];

export default function HomePage() {
    const [lang, setLang] = useState("fr");
    return (
        <OnePageLayout
            header={
                <Header
                    siteName={siteName}
                    links={navigation}
                    lang={lang}
                    onLanguageChange={setLang}
                />
            }
            footer={<Footer {...footer} />}
        >
            {
                BLOCKS.map(
                    (Block, i) => <Block key={i} />
                )
            }
        </OnePageLayout>
    );
}
