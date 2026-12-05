import Logo from "../../atoms/Logo";
import styles from "./Brand.module.css";

export default function Brand({ name, href = "#top" }) {
  return (
    <a href={href} className={styles.root}>
      <Logo size={44} />
      <span className={styles.name}>{name}</span>
    </a>
  );
}