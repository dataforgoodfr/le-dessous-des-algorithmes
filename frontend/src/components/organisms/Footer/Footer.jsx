import { useTranslation } from "react-i18next";
import Link from "../../atoms/Link";
import Logo from "../../atoms/Logo";
import Text from "../../atoms/Text";
import styles from "./Footer.module.css";

export default function Footer() {
  const { t } = useTranslation();
  const { links, mention } = t("footer", { returnObjects: true });

  return (
    <footer className={styles.root}>
      <div className={styles.inner}>
        <Logo />
        <ul className={styles.links}>
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} external={l.external}>{l.label}</Link>
            </li>
          ))}
        </ul>
        {mention && <Text muted as="small">{mention}</Text>}
      </div>
    </footer>
  );
}