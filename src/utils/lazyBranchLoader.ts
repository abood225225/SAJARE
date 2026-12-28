import { FamilyMember } from '../types';

export const DEFAULT_LAZY_THRESHOLD = 60;

interface TreeAdjacency {
  childrenByParent: Map<string, string[]>;
  parentsByChild: Map<string, string[]>;
  spousesById: Map<string, string[]>;
  descendantCountById: Map<string, number>;
}

function buildSpousesMap(members: Record<string, FamilyMember>): Map<string, string[]> {
  const spousesById = new Map<string, string[]>();

  const linkPair = (a: string, b: string) => {
    if (!a || !b || a === b || !members[a] || !members[b]) return;
    if (!spousesById.has(a)) spousesById.set(a, []);
    if (!spousesById.get(a)!.includes(b)) spousesById.get(a)!.push(b);
    if (!spousesById.has(b)) spousesById.set(b, []);
    if (!spousesById.get(b)!.includes(a)) spousesById.get(b)!.push(a);
  };

  Object.values(members).forEach((m) => {
    if (!m || !m.id) return;
    if (m.spouseId) linkPair(m.id, m.spouseId);
    if (Array.isArray(m.spouseIds)) {
      m.spouseIds.forEach((sid) => linkPair(m.id, sid));
    }
  });

  return spousesById;
}

function buildTreeAdjacency(members: Record<string, FamilyMember>): TreeAdjacency {
  const childrenByParent = new Map<string, string[]>();
  const parentsByChild = new Map<string, string[]>();
  const spousesById = buildSpousesMap(members);

  Object.values(members).forEach((m) => {
    if (!m || !m.id) return;
    const parents: string[] = [];
    if (m.fatherId && members[m.fatherId] && m.fatherId !== m.id) {
      parents.push(m.fatherId);
      if (!childrenByParent.has(m.fatherId)) childrenByParent.set(m.fatherId, []);
      childrenByParent.get(m.fatherId)!.push(m.id);
    }
    if (m.motherId && members[m.motherId] && m.motherId !== m.id && m.motherId !== m.fatherId) {
      parents.push(m.motherId);
      if (!childrenByParent.has(m.motherId)) childrenByParent.set(m.motherId, []);
      childrenByParent.get(m.motherId)!.push(m.id);
    }
    parentsByChild.set(m.id, parents);
  });

  const descendantCountById = new Map<string, number>();
  Object.keys(members).forEach((rootId) => {
    const kids = childrenByParent.get(rootId) || [];
    if (kids.length === 0) {
      descendantCountById.set(rootId, 0);
      return;
    }
    const seen = new Set<string>([rootId]);
    const q = [...kids];
    for (let i = 0; i < q.length && i < 3000; i++) {
      const cur = q[i];
      if (seen.has(cur)) continue;
      seen.add(cur);
      const nextKids = childrenByParent.get(cur) || [];
      for (const nk of nextKids) {
        if (!seen.has(nk)) q.push(nk);
      }
    }
    descendantCountById.set(rootId, Math.max(0, seen.size - 1));
  });

  return { childrenByParent, parentsByChild, spousesById, descendantCountById };
}

/**
 * Collects all ancestor IDs (both paternal & maternal) plus bidirectional spouse IDs of the target
 * and its ancestors so that expanding/revealing any member in a collapsed branch cleanly opens
 * the exact lineage path down to that member.
 */
export function collectRevealPathIds(
  members: Record<string, FamilyMember>,
  targetId?: string | null,
  options: { includeSpouseAncestors?: boolean } = {}
): string[] {
  if (!targetId || !members[targetId]) return [];

  const includeSpouseAncestors = options.includeSpouseAncestors ?? true;
  const spousesById = buildSpousesMap(members);
  const visitedAncestors = new Set<string>();
  const reveal = new Set<string>();

  const queue: string[] = [targetId];
  const target = members[targetId];
  // If target is an external spouse without parents in tree, also traverse their partner(s)'s ancestors
  if (!target.fatherId && !target.motherId) {
    (spousesById.get(targetId) || []).forEach((sid) => queue.push(sid));
  }

  for (let i = 0; i < queue.length && i < 3000; i++) {
    const curId = queue[i];
    if (!curId || !members[curId] || visitedAncestors.has(curId)) continue;
    visitedAncestors.add(curId);
    reveal.add(curId);

    // Collect bidirectional spouses into `reveal`; when revealing a target interactively,
    // also traverse spouses' ancestors in case the branch is hosted via a deferred partner.
    const spIds = spousesById.get(curId) || [];
    spIds.forEach((sid) => {
      reveal.add(sid);
      if (includeSpouseAncestors) {
        const sp = members[sid];
        if (sp && (sp.fatherId || sp.motherId) && !visitedAncestors.has(sid)) {
          queue.push(sid);
        }
      }
    });

    const m = members[curId];
    if (m.fatherId && members[m.fatherId] && !visitedAncestors.has(m.fatherId)) {
      queue.push(m.fatherId);
    }
    if (m.motherId && members[m.motherId] && !visitedAncestors.has(m.motherId)) {
      queue.push(m.motherId);
    }
  }

  return Array.from(reveal);
}

export interface LazyCollapseOptions {
  minTreeSize?: number;
  rootBranchTierLimit?: number;
  rootNodeBudget?: number;
  includeTargetChildren?: boolean;
}

/**
 * Computes the initial set of collapsed parent IDs for Lazy Branch Loading so that
 * on large family trees only generations close to the root (including linear ancestral spines)
 * and the selected/focal member's lineage + immediate neighborhood are rendered initially.
 */
export function computeLazyCollapsedParents(
  members: Record<string, FamilyMember>,
  focalId?: string | null,
  selectedMemberId?: string | null,
  options: LazyCollapseOptions = {}
): Set<string> {
  const memberIds = Object.keys(members || {});
  const minTreeSize = options.minTreeSize ?? DEFAULT_LAZY_THRESHOLD;
  if (memberIds.length <= minTreeSize) {
    return new Set<string>();
  }

  const rootBranchTierLimit = options.rootBranchTierLimit ?? 2;
  const rootNodeBudget = options.rootNodeBudget ?? 48;
  const includeTargetChildren = options.includeTargetChildren ?? true;

  const { childrenByParent, parentsByChild, spousesById, descendantCountById } = buildTreeAdjacency(members);

  // 1. Identify primary roots (roots with deepest/largest subtrees)
  const roots = memberIds.filter((id) => (parentsByChild.get(id) || []).length === 0);
  const rootSorted = [...roots].sort(
    (a, b) => (descendantCountById.get(b) || 0) - (descendantCountById.get(a) || 0)
  );
  const primaryRootId = rootSorted[0];
  const primaryDescCount = primaryRootId ? (descendantCountById.get(primaryRootId) || 0) : 0;

  const keepOpenParents = new Set<string>();
  const keepOpenQueue: string[] = [];

  rootSorted.forEach((rId) => {
    const dCount = descendantCountById.get(rId) || 0;
    if (rId === primaryRootId || (primaryDescCount > 0 && dCount >= primaryDescCount * 0.45)) {
      keepOpenQueue.push(rId);
    }
  });

  let frontier = [...keepOpenQueue];
  let branchingTiersExpanded = 0;
  let rootKeptCount = 0;
  const rootVisited = new Set<string>();

  for (let tier = 0; tier < 120 && frontier.length > 0; tier++) {
    const nextFrontier: string[] = [];
    let tierBranchingParents = 0;
    let tierChildrenTotal = 0;

    for (const pId of frontier) {
      if (rootVisited.has(pId)) continue;
      rootVisited.add(pId);
      rootKeptCount++;
      const kids = childrenByParent.get(pId) || [];
      if (kids.length >= 2) tierBranchingParents++;
      tierChildrenTotal += kids.length;
    }

    const isWideBranchTier = tierBranchingParents >= 2 || frontier.length >= 3 || tierChildrenTotal >= 4;
    if (isWideBranchTier) {
      branchingTiersExpanded++;
    }

    const allowExpandThisTier =
      !isWideBranchTier ||
      (branchingTiersExpanded <= rootBranchTierLimit && rootKeptCount <= rootNodeBudget);

    if (allowExpandThisTier) {
      for (const pId of frontier) {
        const kids = childrenByParent.get(pId) || [];
        if (kids.length > 0) {
          keepOpenParents.add(pId);
          for (const kId of kids) {
            if (!rootVisited.has(kId)) nextFrontier.push(kId);
          }
        }
      }
    }

    frontier = nextFrontier;
    if (isWideBranchTier && (branchingTiersExpanded >= rootBranchTierLimit || rootKeptCount >= rootNodeBudget)) {
      break;
    }
  }

  // 2. Keep ancestor spine + immediate neighborhood of selected / focal member open
  const anchorId =
    selectedMemberId && members[selectedMemberId]
      ? selectedMemberId
      : focalId && members[focalId]
      ? focalId
      : null;

  if (anchorId) {
    const anchorPath = collectRevealPathIds(members, anchorId, { includeSpouseAncestors: false });
    anchorPath.forEach((id) => keepOpenParents.add(id));

    if (!includeTargetChildren) {
      keepOpenParents.delete(anchorId);
    }
  }

  // Propagate keepOpenParents to all bidirectional spouses of kept-open parents
  const spousesToAlsoKeep: string[] = [];
  keepOpenParents.forEach((id) => {
    const spList = spousesById.get(id) || [];
    spList.forEach((sid) => spousesToAlsoKeep.push(sid));
  });
  spousesToAlsoKeep.forEach((sid) => keepOpenParents.add(sid));

  // 3. Any parent NOT in keepOpenParents that has >= 2 descendants gets collapsed
  const collapsed = new Set<string>();
  memberIds.forEach((id) => {
    if (keepOpenParents.has(id)) return;
    const directKids = (childrenByParent.get(id) || []).length;
    const descCount = descendantCountById.get(id) || 0;
    if (directKids > 0 && descCount >= 2) {
      const spList = spousesById.get(id) || [];
      if (spList.some((sid) => keepOpenParents.has(sid))) return;
      collapsed.add(id);
    }
  });

  return collapsed;
}
