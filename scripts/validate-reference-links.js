#!/usr/bin/env node
/**
 * validate-reference-links.js
 *
 * Guards local supporting-reference links in skills.
 *
 * A skill may link only to its own `references/` directory. This makes a
 * skill portable when installed without the rest of the repository and keeps
 * one canonical owner for each supporting document. Other skills name that
 * owner instead of path-linking its files.
 *
 * Nothing else in CI catches this: validate-artifact-paths.js is scoped to
 * spec/plan/todo artifacts and is explicitly not a general markdown linter.
 *
 * The rule enforced here: every `references/*.md` link in a SKILL.md must
 * resolve to an existing file relative to that skill's own directory. Any
 * `../references/*.md` link is rejected, even when it happens to exist in the
 * repository checkout, because it escapes the installable skill directory.
 *
 * Scope is deliberately narrow: only `references/*.md` links, only SKILL.md
 * files. It is not a general markdown path linter — skills legitimately
 * mention paths that do not exist yet (`tasks/todo.md`, `PERF.md`,
 * `docs/ideas/[idea-name].md`), and those must not fail the build.
 *
 * Exit codes: 0 = all clear, 1 = one or more invalid links.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const SKILLS_DIR = path.resolve(__dirname, '..', 'skills');

// Matches a link to a references/ markdown file, including an invalid path
// traversal such as `../../references/x.md`. Anchored on a non-path character
// so `myreferences/x.md` does not match.
const REFERENCE_LINK_RE = /(?<![A-Za-z0-9._/-])((?:\.\.\/)*references\/[A-Za-z0-9._-]+\.md)/g;

function findViolations(skillDir, skillFile) {
  const violations = [];
  const lines = fs.readFileSync(skillFile, 'utf8').split(/\r?\n/);

  lines.forEach((line, i) => {
    for (const match of line.matchAll(REFERENCE_LINK_RE)) {
      const link = match[1];
      if (link.startsWith('../')) {
        violations.push({ line: i + 1, link, reason: 'leaves the skill directory' });
      } else if (!fs.existsSync(path.resolve(skillDir, link))) {
        violations.push({ line: i + 1, link, reason: 'does not exist in this skill' });
      }
    }
  });

  return violations;
}

function main() {
  console.log('Checking references/ links in skills...\n');

  if (!fs.existsSync(SKILLS_DIR)) {
    console.log('No skills/ directory — nothing to check.');
    return;
  }

  let checked = 0;
  let errors = 0;

  const skillNames = fs.readdirSync(SKILLS_DIR).sort();
  for (const name of skillNames) {
    const skillDir = path.join(SKILLS_DIR, name);
    const skillFile = path.join(skillDir, 'SKILL.md');
    if (!fs.statSync(skillDir).isDirectory() || !fs.existsSync(skillFile)) continue;

    checked++;
    const violations = findViolations(skillDir, skillFile);

    if (violations.length === 0) {
      console.log(`  ✓  skills/${name}/SKILL.md`);
    } else {
      console.log(`  ✗  skills/${name}/SKILL.md`);
      for (const { line, link, reason } of violations) {
        console.log(`       L${line}: ${link} — ${reason}`);
        errors++;
      }
    }
  }

  const status = errors > 0 ? 'FAILED' : 'PASSED';
  console.log(`\n${checked} skills checked — ${errors} error(s) — ${status}`);

  if (errors > 0) {
    console.log('\nSupporting references must live under the current skill\'s `references/` directory.');
    console.log('Use `references/<file>.md` for a local file, or name the owning skill.');
    process.exit(1);
  }
}

main();
