export interface Certification {
  name: string;
  issuer: string;
  issued: string; // "Mon YYYY"
  expires?: string;
}

const certifications: Certification[] = [
  {
    name: "Oracle Certified Professional: Generative AI",
    issuer: "Oracle",
    issued: "Oct 2025",
    expires: "Oct 2027",
  },
  {
    name: "Networking Essentials",
    issuer: "Cisco Networking Academy",
    issued: "Dec 2022",
  },
  {
    name: "Introduction to Java and Object-Oriented Programming",
    issuer: "University of Pennsylvania",
    issued: "Dec 2021",
  },
  {
    name: "Java Full Stack",
    issuer: "Wipro",
    issued: "Oct 2023",
  },
  {
    name: "Python Data Structures",
    issuer: "University of Michigan",
    issued: "Jan 2022",
  },
  {
    name: "Artificial Intelligence Foundation",
    issuer: "Wipro",
    issued: "Mar 2023",
  },
];

const time = (c: Certification) => new Date(`1 ${c.issued}`).getTime();

// Newest first.
export const certificationsByDate = [...certifications].sort((a, b) => time(b) - time(a));
