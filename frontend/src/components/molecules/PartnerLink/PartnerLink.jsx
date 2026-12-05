import Icon from "../../atoms/Icon";
import Link from "../../atoms/Link";
import styles from "./PartnerLink.module.css";

export default function PartnerLink({ name, url, logo, logoIncludesName = false, newTabLabel }) {
  return (
    <Link href={url} external className={styles.root}>
      <img src={logo} alt="" className={styles.logo} />
      <span className={logoIncludesName ? "visually-hidden" : styles.name}>{name}</span>
      <Icon name="external" size={14} className={styles.external} />
      <span className="visually-hidden">({newTabLabel})</span>
    </Link>
  );
}