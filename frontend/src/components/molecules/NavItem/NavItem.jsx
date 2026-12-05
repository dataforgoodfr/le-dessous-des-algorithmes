import Link from "../../atoms/Link";
import styles from "./NavItem.module.css";

export default function NavItem({ href, label, active = false }) {
  return (
    <li className={styles.root}>
      <Link
        href={href}
        className={`${styles.link} ${active ? styles.active : ""}`}
        aria-current={active ? "location" : undefined}
        data-label={label}
      >
        {label}
      </Link>
    </li>
  );
}