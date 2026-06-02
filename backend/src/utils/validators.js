const Joi = require('joi');

// DOI format: 10.XXXX/... 
const DOI_REGEX = /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i;

// ORCID format: 0000-0000-0000-000X
const ORCID_REGEX = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

const validateDOI = (doi) => DOI_REGEX.test(doi);
const validateORCID = (orcid) => ORCID_REGEX.test(orcid);

// Schemas
const paperSchema = Joi.object({
  doi: Joi.string().pattern(DOI_REGEX).required().messages({
    'string.pattern.base': 'DOI formatı geçersiz. Örn: 10.1234/derg.2025.001',
  }),
  title: Joi.string().min(5).max(500).required(),
  abstract: Joi.string().max(5000).allow(''),
  keywords: Joi.array().items(Joi.string().max(100)).max(20).default([]),
  authors: Joi.array().items(Joi.object({
    orcid: Joi.string().pattern(ORCID_REGEX).required().messages({
      'string.pattern.base': 'ORCID formatı geçersiz. Örn: 0000-0001-2345-6789',
    }),
    full_name: Joi.string().required(),
    affiliation: Joi.string().allow(''),
    order: Joi.number().integer().min(1),
    corresponding: Joi.boolean().default(false),
  })).min(1).required(),
  publication: Joi.object({
    year: Joi.number().integer().min(1900).max(2030).required(),
    journal: Joi.string().allow(''),
    volume: Joi.number().integer().allow(null),
    issue: Joi.number().integer().allow(null),
    pages: Joi.string().allow(''),
    published_at: Joi.date().allow(null),
  }).required(),
  references: Joi.array().items(Joi.object({
    doi: Joi.string().pattern(DOI_REGEX).required(),
    title: Joi.string().allow(''),
    year: Joi.number().integer().allow(null),
  })).default([]),
  language: Joi.string().valid('tr', 'en').default('tr'),
  full_text_url: Joi.string().uri().allow(''),
  pdf_available: Joi.boolean().default(false),
});

const searchSchema = Joi.object({
  q: Joi.string().min(2).max(200).required(),
  year_min: Joi.number().integer().min(1900),
  year_max: Joi.number().integer().max(2030),
  journal: Joi.string(),
  author: Joi.string(),
  language: Joi.string().valid('tr', 'en'),
  sort: Joi.string().valid('score', 'year', 'citations').default('score'),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).default(0),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
});

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  username: Joi.string().min(3).max(50).required(),
  full_name: Joi.string().max(100).required(),
  role: Joi.string().valid('user', 'admin').default('user'),
});

const bulkImportSchema = Joi.object({
  papers: Joi.array().items(paperSchema).min(1).max(5000).required(),
});

module.exports = {
  validateDOI,
  validateORCID,
  DOI_REGEX,
  ORCID_REGEX,
  paperSchema,
  searchSchema,
  loginSchema,
  registerSchema,
  bulkImportSchema,
};
