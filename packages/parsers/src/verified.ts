import { ParserTemplate, type ParserTemplateInput } from './template.ts';

const VERIFIED_TEMPLATE_INPUTS: readonly ParserTemplateInput[] = [];

/** Served to phones and used by server-side parsing in every environment, unlike the DEMO templates. */
export const VERIFIED_TEMPLATES: readonly ParserTemplate[] = VERIFIED_TEMPLATE_INPUTS.map((t): ParserTemplate => ParserTemplate.parse(t));
