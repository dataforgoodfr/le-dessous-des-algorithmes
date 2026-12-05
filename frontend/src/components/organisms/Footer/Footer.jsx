import { useTranslation } from "react-i18next";
import Link from "../../atoms/Link";
import PartnerLink from "../../molecules/PartnerLink";
import SocialLinks from "../../molecules/SocialLinks";
import { partners } from "../../../data/partners";
import styles from "./Footer.module.css";

export default function Footer() {
  const { t } = useTranslation();
  const links = t("footer.links", { returnObjects: true });
  const newTab = t("footer.newTab");

  return (
    <footer className={styles.root}>
      <div className={styles.inner}>
        {partners.map((partner) => {
          const socials = partner.socials.map((social) => ({
            ...social,
            label: `${t("footer.socialLabel", {
              partner: partner.name,
              network: t(`footer.networks.${social.network}`),
            })}, ${newTab}`,
          }));

          return (
            <div key={partner.id} className={styles.partner}>
              <PartnerLink
                name={partner.name}
                url={partner.url}
                logo={partner.logo}
                logoIncludesName={partner.logoIncludesName}
                newTabLabel={newTab}
              />
              <SocialLinks
                items={socials}
                label={t("footer.socialsLabel", { partner: partner.name })}
              />
            </div>
          );
        })}

        <nav aria-label={t("footer.linksLabel")} className={styles.nav}>
          <ul className={styles.links}>
            {links.map((link) => (
              <li key={link.label}>
                <Link href={link.href} className={styles.link}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}