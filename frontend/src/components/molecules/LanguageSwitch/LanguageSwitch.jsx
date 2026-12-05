import Switch from "../../atoms/Switch";
import styles from "./LanguageSwitch.module.css";

export default function LanguageSwitch({ lang, onChange }) {
  const isEn = lang === "en";

  return (
    <div className={styles.root}>
      <span className={isEn ? styles.label : styles.active}>FR</span>
      <Switch
        checked={isEn}
        onChange={(checked) => onChange(checked ? "en" : "fr")}
        label="Afficher le site en anglais"
      />
      <span className={isEn ? styles.active : styles.label}>EN</span>
    </div>
  );
}