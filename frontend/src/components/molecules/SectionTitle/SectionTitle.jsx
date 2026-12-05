import Heading from "../../atoms/Heading";
import Text from "../../atoms/Text";
import styles from "./SectionTitle.module.css";

export default function SectionTitle({ title, subtitle }) {
  return (
    <div className={styles.root}>
      <Heading level={2}>{title}</Heading>
      {subtitle && <Text muted>{subtitle}</Text>}
    </div>
  );
}
