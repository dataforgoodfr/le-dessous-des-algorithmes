import {useState} from "react";
import Icon from  "../../atoms/Icon";
import Brand from "../../molecules/Brand";
import NavItem from "../../molecules/NavItem";
import LanguageSwitch from "../../molecules/LanguageSwitch";
import styles from "./Header.module.css";

export default function Header(
    {
        siteName,
        links = [],
        lang,
        onLanguageChange
    }) {
    const [open, setOpen] = useState(false);
  return (
    <header className={styles.root}>
      <div className={styles.inner}>
        <Brand name={siteName} />
          <button
              type="button"
              className={styles.burger}
              aria-expanded={open}
              aria-controls="main-nav"
              aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
              onClick={() => setOpen(!open)}
          >
              <Icon name={open ? "close" : "menu"} size={28} />
        </button>

        <div id="main-nav" className={`${styles.right} ${open ? styles.open : ""}`}>
            <nav aria-label="Navigation principale">
              <ul className={styles.nav}>
                {links.map((link) => (
                  <NavItem key={link.href} href={link.href} label={link.label} />
                ))}
              </ul>
            </nav>
	        <LanguageSwitch lang={lang} onChange={onLanguageChange} />
          </div>
      </div>
    </header>
  );
}