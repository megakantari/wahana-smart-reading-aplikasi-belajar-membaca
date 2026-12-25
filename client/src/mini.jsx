import React from 'react'; import { SKILLS, LEVELS } from '../../shared/vocab.js';
export const Mini = ({ skills }) => <span className="mini">{skills.map((k, i) => <i key={i} className={'lvb' + (k.level ?? 'x')} title={`${SKILLS[i].name}: ${k.level === null ? 'belum dinilai' : LEVELS[k.level]}`}>{SKILLS[i].short[0]}</i>)}</span>;
