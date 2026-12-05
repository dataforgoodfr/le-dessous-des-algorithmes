import Logo from "../../atoms/Logo";
import styles from "./Brand.module.css";

export default function Brand({ name, href = "#top" }) {
  return (
    <a href={href} className={styles.root}>
      <Logo />
      <span className={styles.name}>{name}</span>
    </a>
  );
}