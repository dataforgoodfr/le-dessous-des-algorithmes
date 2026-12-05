import Link from "../../atoms/Link";
import styles from "./NavItem.module.css";

export default function NavItem({ href, label }) {
  return (
    <li className={styles.root}>
      <Link href={href} className={styles.link}>
        {label}
      </Link>
    </li>
  );
}