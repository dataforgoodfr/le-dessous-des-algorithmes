import styles from "./PlaceholderBlock.module.css";

export default function PlaceholderBlock({ id, title }) {
  return (
    <section id={id} className={styles.root}>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.note}>...</p>
    </section>
  );
}