import { useState } from "react";
import { useTranslation } from "react-i18next";
import { availableLanguages } from "../../../i18n";
import Icon from "../../atoms/Icon";
import Brand from "../../molecules/Brand";
import NavItem from "../../molecules/NavItem";
import LanguageSwitch from "../../molecules/LanguageSwitch";
import styles from "./Header.module.css";

export default function Header() {                    // ← plus de props
  const { t, i18n } = useTranslation();               // ← on récupère aussi i18n
  const [open, setOpen] = useState(false);
  const links = t("navigation", { returnObjects: true });

  return (
    <header className={styles.root}>
      <div className={styles.inner}>
        <Brand name={t("header.siteName")} />

        <button
          type="button"
          className={styles.burger}
          aria-expanded={open}
          aria-controls="main-nav"
          aria-label={open ? t("header.closeMenu") : t("header.openMenu")}
          onClick={() => setOpen(!open)}
        >
          <Icon name="menu" size={28} />
        </button>

        <div id="main-nav" className={`${styles.right} ${open ? styles.open : ""}`}>
          <nav aria-label={t("header.navLabel")}>
            <ul className={styles.nav} onClick={() => setOpen(false)}>
              {links.map((link) => (
                <NavItem key={link.href} href={link.href} label={link.label} />
              ))}
            </ul>
          </nav>
          {availableLanguages.length > 1 && (
			<LanguageSwitch
			  lang={i18n.language}
			  onChange={(lng) => i18n.changeLanguage(lng)}
			  label={t("header.switchLanguage")}
			/>
          )}
        </div>
      </div>
    </header>
  );
}
