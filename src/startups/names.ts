// "Acme Labs", "Acme Labs AI", "Acme, Inc." and "Acme.ai" are the same company, and so are "Acme" and "Acme Robots".
const COMPANY_SUFFIX =
  /(?:\s|,|\.)+(?:inc|llc|ltd|gmbh|corp|co|labs?|ai|hq|io|com|technologies|technology|tech|robots|robotics|ventures|capital|health|healthcare|bio|biosciences|therapeutics|systems|software|security|energy|group|holdings)\.?$/i;

export function companyKey(company: string) {
  let name = company.trim();
  for (let shorter = name.replace(COMPANY_SUFFIX, ""); shorter && shorter !== name; shorter = name.replace(COMPANY_SUFFIX, "")) name = shorter;
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}
