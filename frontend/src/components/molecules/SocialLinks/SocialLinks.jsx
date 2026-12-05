import Icon from "../../atoms/Icon";
import Link from "../../atoms/Link";
import styles from "./SocialLinks.module.css";

export default function SocialLinks({ items = [], label }) {
  return (
    <ul className={styles.root} aria-label={label}>
      {items.map((item) => (
        <li key={item.network}>
          <Link href={item.url} external aria-label={item.label} className={styles.link}>
            <Icon name={item.network} size={24} />
          </Link>
        </li>
      ))}
    </ul>
  );
}