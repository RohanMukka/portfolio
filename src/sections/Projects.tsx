import React, { useState } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import LiteStill from '../components/LiteStill';
import SectionHeader from '../components/SectionHeader';
import { projects, LEAD_COUNT, FEATURED_TITLES, type Project } from '../data/projects';
import { diagrams } from '../data/diagrams';
import CaseStudy, { hasCaseStudy } from './work/CaseStudy';
import Explorer from './work/Explorer';
import Leads from './work/Leads';
import { caseStudyLink } from '../lib/caseStudyPath';

const byTitle = (title: string) => projects.find((p) => p.title === title)!;
const FEATURED = FEATURED_TITLES.map(byTitle);
const LEADS = FEATURED.slice(0, LEAD_COUNT);
const NEXT = FEATURED.slice(LEAD_COUNT);
const REST = projects.filter((p) => !FEATURED_TITLES.includes(p.title));

// One project in a line: opens its case study, or its code without one.
const Line = ({ project }: { project: Project }) => {
  const link = hasCaseStudy(project.title) ? caseStudyLink(project.title) : { href: project.links.github, target: '_blank', rel: 'noopener noreferrer' };
  return (
    <li className="border-b border-primary-text/10">
      <a {...link} className="group w-full flex items-center justify-between gap-6 py-5 text-left">
        <span className="min-w-0">
          <span className="block font-display font-bold text-xl md:text-2xl tracking-[-0.03em] text-primary-text group-hover:text-accent transition-colors">
            {project.title}
          </span>
          <span className="block mt-1 text-sm md:text-base text-primary-secondary">{diagrams[project.title]?.fact ?? project.tagline}</span>
        </span>
        <ArrowUpRight size={20} className="shrink-0 text-primary-text transition-transform duration-300 group-hover:rotate-45 group-hover:text-accent" />
      </a>
    </li>
  );
};

const Projects = () => {
  const [all, setAll] = useState(false);

  return (
    <section id="projects" data-chapter="work" className="pt-20 md:pt-24 pb-20 md:pb-28">
      <div className="max-w-[120rem] mx-auto px-6 md:px-14">
        <div className="relative">
          <LiteStill shape="network" className="hidden lg:block absolute right-0 -top-14 w-[22rem]" />
          <SectionHeader index="01" label="Work" title={'Selected *work*'} />
        </div>
        <Leads projects={LEADS} />

        <div id="more-work" className="pt-14 md:pt-20">
          <h3 className="hud text-primary-secondary">Also built</h3>
          <Explorer projects={NEXT} firstNode={LEAD_COUNT} />
          <div className="lg:w-[58%]" data-stage-safe>
            {all && (
              <ul className="mt-8 border-t border-primary-text/10">
                {REST.map((project) => (
                  <React.Fragment key={project.title}>
                    <Line project={project} />
                  </React.Fragment>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => setAll(!all)}
              aria-expanded={all}
              className="mt-6 inline-flex items-center gap-2 py-2 text-sm font-semibold text-primary-text hover:text-accent transition-colors"
            >
              {all ? 'Show fewer' : `Show the other ${REST.length} projects`}
              <ChevronDown size={16} className={`transition-transform duration-300 ${all ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </div>
      <CaseStudy />
    </section>
  );
};

export default Projects;
