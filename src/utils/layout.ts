/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FamilyMember } from '../types';
import { jalaliToGregorian, hijriToGregorian, toEnglishDigits, CalendarType } from './dateHelper';

export interface PositionedNode {
  id: string;
  member: FamilyMember;
  x: number;
  y: number;
  width: number;
  height: number;
  hasChildren?: boolean;
  isCollapsed?: boolean;
  depth?: number;
  isSpouseNode?: boolean;
  partnerId?: string;
}

export interface SVGLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  type: 'marriage' | 'child-drop' | 'parent-bridge' | 'child-connect';
  m1Id?: string;
  m2Id?: string;
  parentId?: string;
  childId?: string;
  pathData?: string;
  casingPathData?: string;
  heartX?: number;
  heartY?: number;
  isDivorced?: boolean;
  archOffset?: number;
}

export interface CoupleRelation {
  id: string;
  m1Id: string;
  m2Id: string;
  spouseNodeId: string;
  isConsanguineous: boolean;
  isDivorced?: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  heartX: number;
  heartY: number;
  orientation: 'vertical' | 'horizontal';
  badgeText?: string;
  pathData?: string;
  casingPathData?: string;
  childExitX?: number;
  childExitY?: number;
  archOffset?: number;
}

export interface SpouseSVGPathResult {
  pathD: string;
  casingPathD: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  heartX: number;
  heartY: number;
  childExitX: number;
  childExitY: number;
}

/**
 * Dedicated function to calculate collision-free SVG path & anchor coordinates for spouses.
 * Prevents vertical child drop lines from colliding with the couple relationship path by
 * separating the spouse connection into an elevated/lateral arched path and routing child
 * connectors from a distinct origin point.
 */
export function calculateSpouseSVGPath(params: {
  node1: { x: number; y: number; width: number; height: number };
  node2: { x: number; y: number; width: number; height: number };
  orientation?: 'vertical' | 'horizontal';
  hasChildren?: boolean;
  isConsanguineous?: boolean;
  archOffset?: number;
}): SpouseSVGPathResult {
  const {
    node1,
    node2,
    orientation = 'vertical',
    hasChildren = false,
    archOffset,
  } = params;

  if (orientation === 'horizontal') {
    // In horizontal layout, generations go left-to-right (x increases).
    // Children exit towards the right (+x).
    // The spouse relation path is placed on the left side of the cards to avoid any collision.
    const isTopToBottom = node1.y <= node2.y;
    const topNode = isTopToBottom ? node1 : node2;
    const bottomNode = isTopToBottom ? node2 : node1;

    // Anchor at the left-third (30%) of each card
    const anchorX1 = topNode.x + topNode.width * 0.3;
    const anchorY1 = topNode.y + topNode.height;
    const anchorX2 = bottomNode.x + bottomNode.width * 0.3;
    const anchorY2 = bottomNode.y;

    const midY = (anchorY1 + anchorY2) / 2;
    const distanceY = Math.max(20, Math.abs(anchorY2 - anchorY1));
    const archDist = archOffset ?? Math.max(14, Math.min(28, distanceY * 0.45));
    const controlX = Math.min(anchorX1, anchorX2) - archDist;

    // Smooth vector Bezier curves branching from Marriage Node (controlX, midY) to both spouses with C1 continuity
    const cp1_1x = anchorX1 - archDist * 0.55;
    const cp1_1y = anchorY1 + (midY - anchorY1) * 0.25;
    const cp1_2x = controlX;
    const cp1_2y = midY - (midY - anchorY1) * 0.35;

    const cp2_1x = controlX;
    const cp2_1y = midY + (anchorY2 - midY) * 0.35;
    const cp2_2x = anchorX2 - archDist * 0.55;
    const cp2_2y = anchorY2 - (anchorY2 - midY) * 0.25;

    const pathD = `M ${anchorX1} ${anchorY1} C ${cp1_1x} ${cp1_1y}, ${cp1_2x} ${cp1_2y}, ${controlX} ${midY} C ${cp2_1x} ${cp2_1y}, ${cp2_2x} ${cp2_2y}, ${anchorX2} ${anchorY2}`;

    // Child line exit point is on the right side (+x) of the couple, completely separated from the spouse arch
    const childExitX = Math.max(topNode.x + topNode.width, bottomNode.x + bottomNode.width);
    const childExitY = midY;

    return {
      pathD,
      casingPathD: pathD,
      startX: anchorX1,
      startY: anchorY1,
      endX: anchorX2,
      endY: anchorY2,
      heartX: controlX,
      heartY: midY,
      childExitX,
      childExitY,
    };
  }

  // Vertical orientation: generations go top-to-bottom (y increases).
  // Children exit downwards towards the bottom (+y).
  // The spouse relation path connects the upper portion of the cards with an upward/lateral arch,
  // passing through the central Marriage Node with standard horizontal tangents.
  const isLeftToRight = node1.x <= node2.x;
  const leftNode = isLeftToRight ? node1 : node2;
  const rightNode = isLeftToRight ? node2 : node1;

  // Anchor on the top edge of the cards so the Bezier curve passes overhead above the nodes
  const startX = leftNode.x + leftNode.width * 0.75;
  const startY = leftNode.y;
  const endX = rightNode.x + rightNode.width * 0.25;
  const endY = rightNode.y;

  const midX = (startX + endX) / 2;
  const distanceX = Math.max(20, Math.abs(endX - startX));
  const archDist = archOffset ?? Math.max(18, Math.min(36, distanceX * 0.35));
  // Marriage Node sits at the top midpoint
  const controlY = Math.min(startY, endY) - archDist;

  // Smooth two-segment vector Bezier path connecting through Marriage Node (midX, controlY)
  const cp1_1x = startX + (midX - startX) * 0.25;
  const cp1_1y = startY - archDist * 0.6;
  const cp1_2x = midX - (midX - startX) * 0.35;
  const cp1_2y = controlY;

  const cp2_1x = midX + (endX - midX) * 0.35;
  const cp2_1y = controlY;
  const cp2_2x = endX - (endX - midX) * 0.25;
  const cp2_2y = endY - archDist * 0.6;

  const pathD = `M ${startX} ${startY} C ${cp1_1x} ${cp1_1y}, ${cp1_2x} ${cp1_2y}, ${midX} ${controlY} C ${cp2_1x} ${cp2_1y}, ${cp2_2x} ${cp2_2y}, ${endX} ${endY}`;

  // Child drop line exits downwards from the bottom edge of the couple cards
  const childExitX = midX;
  const childExitY = Math.max(leftNode.y + leftNode.height, rightNode.y + rightNode.height);

  return {
    pathD,
    casingPathD: pathD,
    startX,
    startY,
    endX,
    endY,
    heartX: midX,
    heartY: controlY,
    childExitX,
    childExitY,
  };
}

export interface TreeLayoutResult {
  nodes: PositionedNode[];
  lines: SVGLine[];
  coupleRelations: CoupleRelation[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export const DEFAULT_HORIZONTAL_NODE_SPACING = 55;
export const DEFAULT_VERTICAL_NODE_SPACING = 175;
export const MIN_HORIZONTAL_NODE_SPACING = 20;
export const MAX_HORIZONTAL_NODE_SPACING = 180;
export const MIN_VERTICAL_NODE_SPACING = 120;
export const MAX_VERTICAL_NODE_SPACING = 300;

const CARD_WIDTH = 156;
const CARD_HEIGHT = 86;
const SPOUSE_SPACING = 14; // space between spouse cards (snug couple proximity)
const DEFAULT_LEVEL_HEIGHT = DEFAULT_VERTICAL_NODE_SPACING; // proportional vertical distance between generations for reduced visual clutter

export interface SpouseAndChildrenLayout {
  memberNode: PositionedNode;
  spouseNode?: PositionedNode;
  spouseNodes?: PositionedNode[];
  coupleRelation?: CoupleRelation;
  coupleRelations?: CoupleRelation[];
  marriageLine?: SVGLine;
  marriageLines?: SVGLine[];
  dropLine?: SVGLine;
  bridgeLine?: SVGLine;
  childConnectLines: SVGLine[];
  branchMidpoint: number;
  nextCoord: number;
}

/**
 * Helper to determine ordered list of persons in a marriage cluster so the shared partner sits in the center:
 * e.g., [Husband 1] <---> [Woman] <---> [Husband 2]
 * or    [Wife 1]    <---> [Man]   <---> [Wife 2]
 */
export function orderClusterPersons(member: FamilyMember, allSpouses: FamilyMember[]): FamilyMember[] {
  if (allSpouses.length === 0) return [member];
  if (allSpouses.length === 1) return [member, allSpouses[0]];
  if (allSpouses.length === 2) {
    const sp0 = allSpouses[0];
    const sp1 = allSpouses[1];
    const isSp0Shared = (sp0.spouseIds || []).includes(member.id) && (sp0.spouseIds || []).includes(sp1.id);
    const isSp1Shared = (sp1.spouseIds || []).includes(member.id) && (sp1.spouseIds || []).includes(sp0.id);
    const isMemberShared = (member.spouseIds || []).includes(sp0.id) && (member.spouseIds || []).includes(sp1.id);

    if (isSp0Shared) {
      // sp0 (e.g. Woman) sits between member (Husband 1) and sp1 (Husband 2)
      return [member, sp0, sp1];
    }
    if (isSp1Shared) {
      return [member, sp1, sp0];
    }
    if (isMemberShared) {
      return [sp0, member, sp1];
    }
    return [sp0, member, sp1];
  }
  const memberSlot = Math.floor(allSpouses.length / 2);
  return [
    ...allSpouses.slice(0, memberSlot),
    member,
    ...allSpouses.slice(memberSlot),
  ];
}

/**
 * Calculates optimal, collision-free coordinates for member, spouse(s), and child connectors.
 * Keeps couple relations tightly bound to their local branch to prevent long cross-tree lines.
 */
export function calculateSpouseAndChildrenPositions(params: {
  member: FamilyMember;
  spouse?: FamilyMember;
  spouses?: FamilyMember[];
  children: FamilyMember[];
  childMidpoints: number[];
  depth: number;
  currentCoord: number;
  startCoordForChildren: number;
  orientation: 'vertical' | 'horizontal';
  isConsanguineousCouple: boolean;
  spouseHasParentsInTree: boolean;
  shouldRenderSpouseAndChildrenHere: boolean;
  isCollapsed: boolean;
  cardWidth?: number;
  cardHeight?: number;
  spouseSpacing?: number;
  spouseSpacingY?: number;
  levelHeight?: number;
  levelWidth?: number;
  memberHasParentsInTree?: boolean;
  spousesWithParentsIds?: Set<string>;
  proxySpouseIds?: Set<string>;
  coSpouseLinks?: Array<{ viaSpouseId: string; coSpouse: FamilyMember }>;
  actualHasChildren?: boolean;
}): SpouseAndChildrenLayout {
  const {
    member,
    spouse,
    spouses,
    children,
    childMidpoints,
    depth,
    currentCoord,
    startCoordForChildren,
    orientation,
    isConsanguineousCouple,
    spouseHasParentsInTree,
    shouldRenderSpouseAndChildrenHere,
    isCollapsed,
    cardWidth = CARD_WIDTH,
    cardHeight = CARD_HEIGHT,
    spouseSpacing = SPOUSE_SPACING,
    spouseSpacingY = 20,
    levelHeight = DEFAULT_LEVEL_HEIGHT,
    levelWidth = 230,
    memberHasParentsInTree,
    spousesWithParentsIds,
    proxySpouseIds,
    coSpouseLinks,
    actualHasChildren,
  } = params;

  const memberId = member.id;
  // Consolidate all direct spouses into a unified list
  const allSpouses: FamilyMember[] = [];
  if (spouses && spouses.length > 0) {
    spouses.forEach((sp) => {
      if (sp && !allSpouses.some((s) => s.id === sp.id)) allSpouses.push(sp);
    });
  } else if (spouse) {
    allSpouses.push(spouse);
  }

  const coSpousePartnerMap = new Map<string, string>();
  const buildOrderedClusterPersons = (): FamilyMember[] => {
    const baseOrdered = orderClusterPersons(member, allSpouses);
    if (!coSpouseLinks || coSpouseLinks.length === 0) return baseOrdered;
    const result = [...baseOrdered];
    const seenIds = new Set(result.map((p) => p.id));
    const byVia = new Map<string, FamilyMember[]>();
    coSpouseLinks.forEach(({ viaSpouseId, coSpouse }) => {
      if (!coSpouse || seenIds.has(coSpouse.id)) return;
      seenIds.add(coSpouse.id);
      coSpousePartnerMap.set(coSpouse.id, viaSpouseId);
      if (!byVia.has(viaSpouseId)) byVia.set(viaSpouseId, []);
      byVia.get(viaSpouseId)!.push(coSpouse);
    });
    byVia.forEach((coList, viaId) => {
      const vIdx = result.findIndex((p) => p.id === viaId);
      const mIdx = result.findIndex((p) => p.id === memberId);
      if (vIdx < 0) {
        result.push(...coList);
      } else if (vIdx >= mIdx) {
        result.splice(vIdx + 1, 0, ...coList);
      } else {
        result.splice(vIdx, 0, ...coList);
      }
    });
    return result;
  };

  const clusterMembers = buildOrderedClusterPersons();
  const hasSpouse = clusterMembers.length > 1;
  const hasChildrenForLayout = children.length > 0;
  const hasChildren = actualHasChildren !== undefined ? actualHasChildren : hasChildrenForLayout;
  const childConnectLines: SVGLine[] = [];
  let dropLine: SVGLine | undefined;
  let bridgeLine: SVGLine | undefined;
  let marriageLine: SVGLine | undefined;
  const marriageLines: SVGLine[] = [];
  let coupleRelation: CoupleRelation | undefined;
  const coupleRelations: CoupleRelation[] = [];
  let spouseNode: PositionedNode | undefined;
  const spouseNodes: PositionedNode[] = [];
  let memberNode!: PositionedNode;
  let branchMidpoint = currentCoord;
  let nextCoord = currentCoord;

  /**
   * Shared helper to position all cluster nodes (member + 1..N spouses + any co-spouses) and build
   * exact partner marriage links (preventing fake co-spouse links).
   */
  const buildClusterNodesAndMarriages = (axis: 'vertical' | 'horizontal', actualStart: number, fixedAxisCoord: number) => {
    const orderedMembers = clusterMembers;
    const totalCount = orderedMembers.length;
    const cardAxisSize = axis === 'vertical' ? cardWidth : cardHeight;
    const gapAxisSize = axis === 'vertical' ? spouseSpacing : spouseSpacingY;
    const totalCoupleSpan = totalCount * cardAxisSize + (totalCount - 1) * gapAxisSize;
    const nodesMap = new Map<string, PositionedNode>();

    orderedMembers.forEach((curM, slot) => {
      const curAxisCoord = actualStart + slot * (cardAxisSize + gapAxisSize);
      const nx = axis === 'vertical' ? curAxisCoord : fixedAxisCoord;
      const ny = axis === 'vertical' ? fixedAxisCoord : curAxisCoord;

      if (curM.id === memberId) {
        memberNode = {
          id: memberId,
          member,
          x: nx,
          y: ny,
          width: cardWidth,
          height: cardHeight,
          hasChildren,
          isCollapsed,
          depth,
        };
        nodesMap.set(curM.id, memberNode);
      } else {
        const partnerTargetId = coSpousePartnerMap.get(curM.id) || memberId;
        const useProxyId = proxySpouseIds
          ? proxySpouseIds.has(curM.id)
          : Boolean(isConsanguineousCouple || spouseHasParentsInTree);
        const spouseNodeId = useProxyId ? `spouse_${partnerTargetId}_${curM.id}` : curM.id;
        const spNode: PositionedNode = {
          id: spouseNodeId,
          member: curM,
          x: nx,
          y: ny,
          width: cardWidth,
          height: cardHeight,
          hasChildren,
          isCollapsed,
          depth,
          isSpouseNode: true,
          partnerId: partnerTargetId,
        };
        spouseNodes.push(spNode);
        // Index by BOTH canonical member ID and exact positioned node ID so lookup never relies on fragile regex
        nodesMap.set(curM.id, spNode);
        nodesMap.set(spNode.id, spNode);
      }
    });

    const memberSlot = orderedMembers.findIndex((p) => p.id === memberId);

    // Link each spouse/co-spouse directly to its actual married partner in the cluster
    orderedMembers.forEach((curM, slot) => {
      if (slot === memberSlot || curM.id === memberId) return;

      const partnerTargetId = coSpousePartnerMap.get(curM.id) || memberId;
      const partnerSlot = orderedMembers.findIndex((p) => p.id === partnerTargetId);
      const effectivePartnerSlot = partnerSlot >= 0 ? partnerSlot : memberSlot;
      const partnerObj = partnerSlot >= 0 ? orderedMembers[partnerSlot] : member;

      const p1 = slot < effectivePartnerSlot ? curM : partnerObj;
      const p2 = slot < effectivePartnerSlot ? partnerObj : curM;
      const node1 = nodesMap.get(p1.id)!;
      const node2 = nodesMap.get(p2.id)!;
      const hopCount = Math.abs(slot - effectivePartnerSlot);
      const archOffset =
        hopCount > 1
          ? axis === 'vertical'
            ? Math.max(40, 22 + hopCount * 22)
            : Math.max(36, 20 + hopCount * 18)
          : undefined;

      const p1HasParents = p1.id === memberId
        ? Boolean(memberHasParentsInTree ?? isConsanguineousCouple)
        : Boolean(spousesWithParentsIds?.has(p1.id));
      const p2HasParents = p2.id === memberId
        ? Boolean(memberHasParentsInTree ?? isConsanguineousCouple)
        : Boolean(spousesWithParentsIds?.has(p2.id));
      const pairIsConsanguineous = Boolean(p1HasParents && p2HasParents);

      const spousePath = calculateSpouseSVGPath({
        node1,
        node2,
        orientation: axis,
        hasChildren: hasChildrenForLayout,
        isConsanguineous: pairIsConsanguineous,
        archOffset,
      });

      const isDivorced = Boolean(
        (p1.divorcedSpouseIds && p1.divorcedSpouseIds.includes(p2.id)) ||
        (p2.divorcedSpouseIds && p2.divorcedSpouseIds.includes(p1.id))
      );

      const spTargetNode = node2.isSpouseNode ? node2 : node1.isSpouseNode ? node1 : node2;

      const cRel: CoupleRelation = {
        id: `couple_${p1.id}_${p2.id}`,
        m1Id: node1.id,
        m2Id: node2.id,
        spouseNodeId: spTargetNode.id,
        isConsanguineous: pairIsConsanguineous,
        isDivorced,
        x1: spousePath.startX,
        y1: spousePath.startY,
        x2: spousePath.endX,
        y2: spousePath.endY,
        heartX: spousePath.heartX,
        heartY: spousePath.heartY,
        orientation: axis,
        badgeText: pairIsConsanguineous ? 'پیوند خویشاوندی' : undefined,
        pathData: spousePath.pathD,
        casingPathData: spousePath.casingPathD,
        childExitX: spousePath.childExitX,
        childExitY: spousePath.childExitY,
        archOffset,
      };
      coupleRelations.push(cRel);

      const mLine: SVGLine = {
        id: `line_marriage_${p1.id}_${p2.id}`,
        x1: spousePath.startX,
        y1: spousePath.startY,
        x2: spousePath.endX,
        y2: spousePath.endY,
        type: 'marriage',
        m1Id: node1.id,
        m2Id: node2.id,
        isDivorced,
        pathData: spousePath.pathD,
        casingPathData: spousePath.casingPathD,
        heartX: spousePath.heartX,
        heartY: spousePath.heartY,
        archOffset,
      };
      marriageLines.push(mLine);
    });

    spouseNode = spouseNodes[0];
    coupleRelation = coupleRelations[0];
    marriageLine = marriageLines[0];

    return { orderedMembers, nodesMap, totalCoupleSpan };
  };

  if (orientation === 'horizontal') {
    const x = depth * levelWidth + 50;

    if (hasChildrenForLayout) {
      const childrenCenterY = (childMidpoints[0] + childMidpoints[childMidpoints.length - 1]) / 2;

      if (hasSpouse && shouldRenderSpouseAndChildrenHere) {
        const totalCount = clusterMembers.length;
        const totalCoupleHeight = totalCount * cardHeight + (totalCount - 1) * spouseSpacingY;
        const coupleTop = childrenCenterY - totalCoupleHeight / 2;
        const actualTop = Math.max(coupleTop, startCoordForChildren);

        const { orderedMembers, nodesMap } = buildClusterNodesAndMarriages('horizontal', actualTop, x);

        const bottommostY = Math.max(memberNode.y + cardHeight, ...spouseNodes.map((n) => n.y + n.height));
        const topmostY = Math.min(memberNode.y, ...spouseNodes.map((n) => n.y));

        branchMidpoint = (topmostY + bottommostY) / 2;
        nextCoord = Math.max(currentCoord, bottommostY);

        const dropX1 = x + cardWidth;
        const dropX2 = x + cardWidth + (levelWidth - cardWidth) / 2;
        const assignedChildIndices = new Set<number>();

        // 1. Connect children belonging to each specific marriage node
        coupleRelations.forEach((cRel) => {
          const n1 = nodesMap.get(cRel.m1Id);
          const n2 = nodesMap.get(cRel.m2Id);
          const id1 = n1?.member?.id;
          const id2 = n2?.member?.id;

          const mIndices = children
            .map((c, idx) => {
              if (assignedChildIndices.has(idx)) return -1;
              if (c.isNotFromSpouse) return -1;
              const isP1 = c.motherId === id1 || c.fatherId === id1;
              const isP2 = c.motherId === id2 || c.fatherId === id2;
              if (isP1 && isP2) return idx;
              return -1;
            })
            .filter((idx) => idx >= 0);

          if (mIndices.length > 0) {
            mIndices.forEach((idx) => assignedChildIndices.add(idx));
            const dropY = cRel.heartY ?? ((cRel.y1 + cRel.y2) / 2);

            childConnectLines.push({
              id: `line_drop_${cRel.id}`,
              x1: dropX1,
              y1: dropY,
              x2: dropX2,
              y2: dropY,
              type: 'child-drop',
              parentId: cRel.id,
            });

            const minY = Math.min(...mIndices.map((i) => childMidpoints[i]));
            const maxY = Math.max(...mIndices.map((i) => childMidpoints[i]));
            childConnectLines.push({
              id: `line_bridge_${cRel.id}`,
              x1: dropX2,
              y1: Math.min(dropY, minY),
              x2: dropX2,
              y2: Math.max(dropY, maxY),
              type: 'parent-bridge',
              parentId: cRel.id,
            });

            mIndices.forEach((idx) => {
              const child = children[idx];
              childConnectLines.push({
                id: `line_child_connect_${child.id}_${cRel.id}`,
                x1: dropX2,
                y1: childMidpoints[idx],
                x2: (depth + 1) * levelWidth + 50,
                y2: childMidpoints[idx],
                type: 'child-connect',
                childId: child.id,
                parentId: cRel.id,
              });
            });
          }
        });

        // 2. Connect single-parent or exclusive children
        orderedMembers.forEach((p) => {
          const pNode = nodesMap.get(p.id);
          if (!pNode) return;
          const pIndices = children
            .map((c, idx) => {
              if (assignedChildIndices.has(idx)) return -1;
              if (c.motherId === p.id || c.fatherId === p.id) return idx;
              return -1;
            })
            .filter((idx) => idx >= 0);

          if (pIndices.length > 0) {
            pIndices.forEach((idx) => assignedChildIndices.add(idx));
            const pDropY = pNode.y + cardHeight / 2;

            childConnectLines.push({
              id: `line_single_drop_${pNode.id}`,
              x1: dropX1,
              y1: pDropY,
              x2: dropX2,
              y2: pDropY,
              type: 'child-drop',
              parentId: pNode.id,
            });

            const minY = Math.min(...pIndices.map((i) => childMidpoints[i]));
            const maxY = Math.max(...pIndices.map((i) => childMidpoints[i]));
            childConnectLines.push({
              id: `line_bridge_${pNode.id}`,
              x1: dropX2,
              y1: Math.min(pDropY, minY),
              x2: dropX2,
              y2: Math.max(pDropY, maxY),
              type: 'parent-bridge',
              parentId: pNode.id,
            });

            pIndices.forEach((idx) => {
              const child = children[idx];
              childConnectLines.push({
                id: `line_child_connect_${child.id}_${pNode.id}`,
                x1: dropX2,
                y1: childMidpoints[idx],
                x2: (depth + 1) * levelWidth + 50,
                y2: childMidpoints[idx],
                type: 'child-connect',
                childId: child.id,
                parentId: pNode.id,
              });
            });
          }
        });

        // 3. Fallback for any remaining unassigned children
        const remainingIndices = children
          .map((_, idx) => (!assignedChildIndices.has(idx) ? idx : -1))
          .filter((idx) => idx >= 0);

        if (remainingIndices.length > 0) {
          const fallbackDropY = branchMidpoint;
          childConnectLines.push({
            id: `line_fallback_drop_${memberId}`,
            x1: dropX1,
            y1: fallbackDropY,
            x2: dropX2,
            y2: fallbackDropY,
            type: 'child-drop',
            parentId: memberId,
          });
          const minY = Math.min(...remainingIndices.map((i) => childMidpoints[i]));
          const maxY = Math.max(...remainingIndices.map((i) => childMidpoints[i]));
          childConnectLines.push({
            id: `line_fallback_bridge_${memberId}`,
            x1: dropX2,
            y1: Math.min(fallbackDropY, minY),
            x2: dropX2,
            y2: Math.max(fallbackDropY, maxY),
            type: 'parent-bridge',
            parentId: memberId,
          });
          remainingIndices.forEach((idx) => {
            const child = children[idx];
            childConnectLines.push({
              id: `line_child_connect_${child.id}_fb_${memberId}`,
              x1: dropX2,
              y1: childMidpoints[idx],
              x2: (depth + 1) * levelWidth + 50,
              y2: childMidpoints[idx],
              type: 'child-connect',
              childId: child.id,
              parentId: memberId,
            });
          });
        }
      } else {
        const parentTop = childrenCenterY - cardHeight / 2;
        const actualTop = Math.max(parentTop, startCoordForChildren);
        memberNode = {
          id: memberId,
          member,
          x,
          y: actualTop,
          width: cardWidth,
          height: cardHeight,
          hasChildren,
          isCollapsed,
          depth,
        };
        branchMidpoint = actualTop + cardHeight / 2;
        nextCoord = Math.max(currentCoord, actualTop + cardHeight);

        const dropX1 = x + cardWidth;
        const dropX2 = x + cardWidth + (levelWidth - cardWidth) / 2;
        dropLine = {
          id: `line_single_drop_${memberId}`,
          x1: dropX1,
          y1: branchMidpoint,
          x2: dropX2,
          y2: branchMidpoint,
          type: 'child-drop',
          parentId: memberId,
        };

        bridgeLine = {
          id: `line_bridge_${memberId}`,
          x1: dropX2,
          y1: childMidpoints[0],
          x2: dropX2,
          y2: childMidpoints[childMidpoints.length - 1],
          type: 'parent-bridge',
          parentId: memberId,
        };

        children.forEach((child, idx) => {
          childConnectLines.push({
            id: `line_child_connect_${child.id}_single_${memberId}`,
            x1: dropX2,
            y1: childMidpoints[idx],
            x2: (depth + 1) * levelWidth + 50,
            y2: childMidpoints[idx],
            type: 'child-connect',
            childId: child.id,
            parentId: memberId,
          });
        });
      }
    } else {
      // Horizontal without children
      if (hasSpouse && shouldRenderSpouseAndChildrenHere) {
        const { totalCoupleSpan } = buildClusterNodesAndMarriages('horizontal', currentCoord, x);
        branchMidpoint = currentCoord + totalCoupleSpan / 2;
        nextCoord = currentCoord + totalCoupleSpan;
      } else {
        const mY = currentCoord;
        memberNode = {
          id: memberId,
          member,
          x,
          y: mY,
          width: cardWidth,
          height: cardHeight,
          hasChildren,
          isCollapsed,
          depth,
        };
        branchMidpoint = mY + cardHeight / 2;
        nextCoord = mY + cardHeight;
      }
    }
  } else {
    // Vertical orientation (Default)
    const y = depth * levelHeight + 50;

    if (hasChildrenForLayout) {
      const childrenMinX = childMidpoints[0];
      const childrenMaxX = childMidpoints[childMidpoints.length - 1];
      const childrenCenter = (childrenMinX + childrenMaxX) / 2;

      if (hasSpouse && shouldRenderSpouseAndChildrenHere) {
        const totalCount = clusterMembers.length;
        const totalCoupleWidth = totalCount * cardWidth + (totalCount - 1) * spouseSpacing;
        const coupleLeft = childrenCenter - totalCoupleWidth / 2;
        const actualLeft = Math.max(coupleLeft, startCoordForChildren);

        const { orderedMembers, nodesMap } = buildClusterNodesAndMarriages('vertical', actualLeft, y);

        const rightmostX = Math.max(memberNode.x + cardWidth, ...spouseNodes.map((n) => n.x + n.width));
        const leftmostX = Math.min(memberNode.x, ...spouseNodes.map((n) => n.x));

        branchMidpoint = (leftmostX + rightmostX) / 2;
        nextCoord = Math.max(currentCoord, rightmostX);

        const dropY1 = y + cardHeight;
        const dropY2 = y + cardHeight + (levelHeight - cardHeight) / 2;
        const assignedChildIndices = new Set<number>();

        // 1. Connect children belonging to each specific marriage node
        coupleRelations.forEach((cRel) => {
          const n1 = nodesMap.get(cRel.m1Id);
          const n2 = nodesMap.get(cRel.m2Id);
          const id1 = n1?.member?.id;
          const id2 = n2?.member?.id;

          const mIndices = children
            .map((c, idx) => {
              if (assignedChildIndices.has(idx)) return -1;
              if (c.isNotFromSpouse) return -1;
              const isP1 = c.motherId === id1 || c.fatherId === id1;
              const isP2 = c.motherId === id2 || c.fatherId === id2;
              if (isP1 && isP2) return idx;
              return -1;
            })
            .filter((idx) => idx >= 0);

          if (mIndices.length > 0) {
            mIndices.forEach((idx) => assignedChildIndices.add(idx));
            const dropX = cRel.heartX ?? ((cRel.x1 + cRel.x2) / 2);

            childConnectLines.push({
              id: `line_drop_${cRel.id}`,
              x1: dropX,
              y1: dropY1,
              x2: dropX,
              y2: dropY2,
              type: 'child-drop',
              parentId: cRel.id,
            });

            const minX = Math.min(...mIndices.map((i) => childMidpoints[i]));
            const maxX = Math.max(...mIndices.map((i) => childMidpoints[i]));
            childConnectLines.push({
              id: `line_bridge_${cRel.id}`,
              x1: Math.min(dropX, minX),
              y1: dropY2,
              x2: Math.max(dropX, maxX),
              y2: dropY2,
              type: 'parent-bridge',
              parentId: cRel.id,
            });

            mIndices.forEach((idx) => {
              const child = children[idx];
              childConnectLines.push({
                id: `line_child_connect_${child.id}_${cRel.id}`,
                x1: childMidpoints[idx],
                y1: dropY2,
                x2: childMidpoints[idx],
                y2: (depth + 1) * levelHeight + 50,
                type: 'child-connect',
                childId: child.id,
                parentId: cRel.id,
              });
            });
          }
        });

        // 2. Connect single-parent or exclusive children
        orderedMembers.forEach((p) => {
          const pNode = nodesMap.get(p.id);
          if (!pNode) return;
          const pIndices = children
            .map((c, idx) => {
              if (assignedChildIndices.has(idx)) return -1;
              if (c.motherId === p.id || c.fatherId === p.id) return idx;
              return -1;
            })
            .filter((idx) => idx >= 0);

          if (pIndices.length > 0) {
            pIndices.forEach((idx) => assignedChildIndices.add(idx));
            const pDropX = pNode.x + cardWidth / 2;

            childConnectLines.push({
              id: `line_single_drop_${pNode.id}`,
              x1: pDropX,
              y1: dropY1,
              x2: pDropX,
              y2: dropY2,
              type: 'child-drop',
              parentId: pNode.id,
            });

            const minX = Math.min(...pIndices.map((i) => childMidpoints[i]));
            const maxX = Math.max(...pIndices.map((i) => childMidpoints[i]));
            childConnectLines.push({
              id: `line_bridge_${pNode.id}`,
              x1: Math.min(pDropX, minX),
              y1: dropY2,
              x2: Math.max(pDropX, maxX),
              y2: dropY2,
              type: 'parent-bridge',
              parentId: pNode.id,
            });

            pIndices.forEach((idx) => {
              const child = children[idx];
              childConnectLines.push({
                id: `line_child_connect_${child.id}_${pNode.id}`,
                x1: childMidpoints[idx],
                y1: dropY2,
                x2: childMidpoints[idx],
                y2: (depth + 1) * levelHeight + 50,
                type: 'child-connect',
                childId: child.id,
                parentId: pNode.id,
              });
            });
          }
        });

        // 3. Fallback for any remaining unassigned children
        const remainingIndices = children
          .map((_, idx) => (!assignedChildIndices.has(idx) ? idx : -1))
          .filter((idx) => idx >= 0);

        if (remainingIndices.length > 0) {
          const fallbackDropX = branchMidpoint;
          childConnectLines.push({
            id: `line_fallback_drop_${memberId}`,
            x1: fallbackDropX,
            y1: dropY1,
            x2: fallbackDropX,
            y2: dropY2,
            type: 'child-drop',
            parentId: memberId,
          });
          const minX = Math.min(...remainingIndices.map((i) => childMidpoints[i]));
          const maxX = Math.max(...remainingIndices.map((i) => childMidpoints[i]));
          childConnectLines.push({
            id: `line_fallback_bridge_${memberId}`,
            x1: Math.min(fallbackDropX, minX),
            y1: dropY2,
            x2: Math.max(fallbackDropX, maxX),
            y2: dropY2,
            type: 'parent-bridge',
            parentId: memberId,
          });
          remainingIndices.forEach((idx) => {
            const child = children[idx];
            childConnectLines.push({
              id: `line_child_connect_${child.id}_fb_${memberId}`,
              x1: childMidpoints[idx],
              y1: dropY2,
              x2: childMidpoints[idx],
              y2: (depth + 1) * levelHeight + 50,
              type: 'child-connect',
              childId: child.id,
              parentId: memberId,
            });
          });
        }
      } else {
        const parentLeft = childrenCenter - cardWidth / 2;
        const actualLeft = Math.max(parentLeft, startCoordForChildren);
        memberNode = {
          id: memberId,
          member,
          x: actualLeft,
          y,
          width: cardWidth,
          height: cardHeight,
          hasChildren,
          isCollapsed,
          depth,
        };
        branchMidpoint = actualLeft + cardWidth / 2;
        nextCoord = Math.max(currentCoord, actualLeft + cardWidth);

        const dropY1 = y + cardHeight;
        const dropY2 = y + cardHeight + (levelHeight - cardHeight) / 2;
        dropLine = {
          id: `line_single_drop_${memberId}`,
          x1: branchMidpoint,
          y1: dropY1,
          x2: branchMidpoint,
          y2: dropY2,
          type: 'child-drop',
          parentId: memberId,
        };

        bridgeLine = {
          id: `line_bridge_${memberId}`,
          x1: childMidpoints[0],
          y1: dropY2,
          x2: childMidpoints[childMidpoints.length - 1],
          y2: dropY2,
          type: 'parent-bridge',
          parentId: memberId,
        };

        children.forEach((child, idx) => {
          childConnectLines.push({
            id: `line_child_connect_${child.id}_single_${memberId}`,
            x1: childMidpoints[idx],
            y1: dropY2,
            x2: childMidpoints[idx],
            y2: (depth + 1) * levelHeight + 50,
            type: 'child-connect',
            childId: child.id,
            parentId: memberId,
          });
        });
      }
    } else {
      // Vertical without children
      if (hasSpouse && shouldRenderSpouseAndChildrenHere) {
        const { totalCoupleSpan } = buildClusterNodesAndMarriages('vertical', currentCoord, y);
        branchMidpoint = currentCoord + totalCoupleSpan / 2;
        nextCoord = currentCoord + totalCoupleSpan;
      } else {
        const mX = currentCoord;
        memberNode = {
          id: memberId,
          member,
          x: mX,
          y,
          width: cardWidth,
          height: cardHeight,
          hasChildren,
          isCollapsed,
          depth,
        };
        branchMidpoint = mX + cardWidth / 2;
        nextCoord = mX + cardWidth;
      }
    }
  }

  return {
    memberNode,
    spouseNode,
    spouseNodes,
    coupleRelation,
    coupleRelations,
    marriageLine,
    marriageLines,
    dropLine,
    bridgeLine,
    childConnectLines,
    branchMidpoint,
    nextCoord,
  };
}

/**
 * Recursively computes the boundary profile (min & max coordinate by relative depth) of a subtree.
 */
export function getSubtreeProfileRecursive(
  nodeId: string,
  relDepth: number,
  nodesMap: Map<string, PositionedNode>,
  childrenMap: Map<string, string[]>,
  orientation: 'vertical' | 'horizontal',
  visited: Set<string> = new Set(),
  externalCoUnionsMap?: Map<string, string[]>,
  clusterExtraNodesMap?: Map<string, string[]>
): Map<number, { min: number; max: number }> {
  const profile = new Map<number, { min: number; max: number }>();
  if (visited.has(nodeId)) return profile;
  visited.add(nodeId);

  const node = nodesMap.get(nodeId);
  if (node) {
    let min = orientation === 'vertical' ? node.x : node.y;
    let max = orientation === 'vertical' ? node.x + node.width : node.y + node.height;

    // Include spouse nodes if present in the same branch
    const spouseIds = (node.member?.spouseIds && node.member.spouseIds.length > 0)
      ? node.member.spouseIds
      : (node.member?.spouseId ? [node.member.spouseId] : []);
    for (const spId of spouseIds) {
      const spouseProxyNode = nodesMap.get(`spouse_${nodeId}_${spId}`);
      let spouseNode: PositionedNode | undefined = spouseProxyNode;
      if (!spouseNode) {
        const directNode = nodesMap.get(spId);
        const maxClusterSpanDist = Math.max(400, (spouseIds.length + 1) * (CARD_WIDTH + SPOUSE_SPACING));
        if (
          directNode &&
          directNode.isSpouseNode &&
          directNode.partnerId === nodeId &&
          Math.hypot(directNode.x - node.x, directNode.y - node.y) < maxClusterSpanDist
        ) {
          spouseNode = directNode;
        }
      }
      if (spouseNode && !visited.has(spouseNode.id)) {
        visited.add(spouseNode.id);
        const spMin = orientation === 'vertical' ? spouseNode.x : spouseNode.y;
        const spMax = orientation === 'vertical' ? spouseNode.x + spouseNode.width : spouseNode.y + spouseNode.height;
        min = Math.min(min, spMin);
        max = Math.max(max, spMax);
      }
    }

    // Include any co-spouse nodes attached to this cluster
    const extraClusterIds = clusterExtraNodesMap?.get(nodeId) || [];
    for (const exId of extraClusterIds) {
      if (visited.has(exId)) continue;
      const exNode = nodesMap.get(exId);
      if (exNode) {
        visited.add(exId);
        const exMin = orientation === 'vertical' ? exNode.x : exNode.y;
        const exMax = orientation === 'vertical' ? exNode.x + exNode.width : exNode.y + exNode.height;
        min = Math.min(min, exMin);
        max = Math.max(max, exMax);
      }
    }

    profile.set(relDepth, { min, max });
  }

  // Merge adjacent external co-union subtrees placed at the same depth
  const coUnionIds = externalCoUnionsMap?.get(nodeId) || [];
  for (const coId of coUnionIds) {
    const coProfile = getSubtreeProfileRecursive(coId, relDepth, nodesMap, childrenMap, orientation, visited, externalCoUnionsMap, clusterExtraNodesMap);
    for (const [d, b] of coProfile.entries()) {
      const cur = profile.get(d);
      if (!cur) {
        profile.set(d, { min: b.min, max: b.max });
      } else {
        cur.min = Math.min(cur.min, b.min);
        cur.max = Math.max(cur.max, b.max);
      }
    }
  }

  const childIds = childrenMap.get(nodeId) || [];
  for (const cId of childIds) {
    const childProfile = getSubtreeProfileRecursive(cId, relDepth + 1, nodesMap, childrenMap, orientation, visited, externalCoUnionsMap, clusterExtraNodesMap);
    for (const [d, b] of childProfile.entries()) {
      const cur = profile.get(d);
      if (!cur) {
        profile.set(d, { min: b.min, max: b.max });
      } else {
        cur.min = Math.min(cur.min, b.min);
        cur.max = Math.max(cur.max, b.max);
      }
    }
  }

  return profile;
}

/**
 * Recursively shifts an entire subtree (member, spouse, and all descendants) by a delta offset.
 */
export function shiftSubtreeRecursive(
  nodeId: string,
  delta: number,
  nodesMap: Map<string, PositionedNode>,
  childrenMap: Map<string, string[]>,
  orientation: 'vertical' | 'horizontal',
  visited: Set<string> = new Set(),
  externalCoUnionsMap?: Map<string, string[]>,
  clusterExtraNodesMap?: Map<string, string[]>
): void {
  if (visited.has(nodeId)) return;
  visited.add(nodeId);

  const node = nodesMap.get(nodeId);
  if (node) {
    if (orientation === 'vertical') {
      node.x += delta;
    } else {
      node.y += delta;
    }

    const spouseIds = (node.member?.spouseIds && node.member.spouseIds.length > 0)
      ? node.member.spouseIds
      : (node.member?.spouseId ? [node.member.spouseId] : []);
    for (const spId of spouseIds) {
      // Look strictly for the specific proxy spouse node of this member first
      const spouseProxyNode = nodesMap.get(`spouse_${nodeId}_${spId}`);
      if (spouseProxyNode && !visited.has(spouseProxyNode.id)) {
        visited.add(spouseProxyNode.id);
        if (orientation === 'vertical') {
          spouseProxyNode.x += delta;
        } else {
          spouseProxyNode.y += delta;
        }
      } else {
        // Only shift by spId if that node is explicitly marked as isSpouseNode for this partner
        const directNode = nodesMap.get(spId);
        if (directNode && directNode.isSpouseNode && directNode.partnerId === nodeId && !visited.has(directNode.id)) {
          visited.add(directNode.id);
          if (orientation === 'vertical') {
            directNode.x += delta;
          } else {
            directNode.y += delta;
          }
        }
      }
    }

    // Shift any co-spouse nodes attached to this cluster
    const extraClusterIds = clusterExtraNodesMap?.get(nodeId) || [];
    for (const exId of extraClusterIds) {
      if (visited.has(exId)) continue;
      const exNode = nodesMap.get(exId);
      if (exNode) {
        visited.add(exId);
        if (orientation === 'vertical') {
          exNode.x += delta;
        } else {
          exNode.y += delta;
        }
      }
    }
  }

  const coUnionIds = externalCoUnionsMap?.get(nodeId) || [];
  for (const coId of coUnionIds) {
    shiftSubtreeRecursive(coId, delta, nodesMap, childrenMap, orientation, visited, externalCoUnionsMap, clusterExtraNodesMap);
  }

  const childIds = childrenMap.get(nodeId) || [];
  for (const cId of childIds) {
    shiftSubtreeRecursive(cId, delta, nodesMap, childrenMap, orientation, visited, externalCoUnionsMap, clusterExtraNodesMap);
  }
}

/**
 * Recursive algorithm that dynamically adjusts horizontal (or vertical) spacing between sibling nodes and subtrees
 * to ensure that no two nodes in adjacent subtrees collide or overlap across any generation levels.
 */
export function adjustSiblingSubtreeSpacingRecursive(
  parentId: string,
  childrenMap: Map<string, string[]>,
  nodesMap: Map<string, PositionedNode>,
  orientation: 'vertical' | 'horizontal' = 'vertical',
  minGap: number = 40,
  visited: Set<string> = new Set(),
  externalCoUnionsMap?: Map<string, string[]>,
  clusterExtraNodesMap?: Map<string, string[]>
): void {
  if (visited.has(parentId)) return;
  visited.add(parentId);

  const coUnionIds = externalCoUnionsMap?.get(parentId) || [];
  for (const coId of coUnionIds) {
    adjustSiblingSubtreeSpacingRecursive(coId, childrenMap, nodesMap, orientation, minGap, visited, externalCoUnionsMap, clusterExtraNodesMap);
  }

  const rawChildren = childrenMap.get(parentId) || [];
  const children = rawChildren.filter((cId) => !visited.has(cId));
  if (children.length === 0) return;

  // 1. Recursively adjust bottom-up for each child's own subtrees first
  for (const childId of children) {
    adjustSiblingSubtreeSpacingRecursive(childId, childrenMap, nodesMap, orientation, minGap, visited, externalCoUnionsMap, clusterExtraNodesMap);
  }

  if (children.length <= 1) return;

  // 2. Adjust sibling-by-sibling contour profile
  for (let i = 0; i < children.length - 1; i++) {
    const leftChildId = children[i];
    const rightChildId = children[i + 1];

    const leftProfile = getSubtreeProfileRecursive(leftChildId, 0, nodesMap, childrenMap, orientation, new Set(), externalCoUnionsMap, clusterExtraNodesMap);
    const rightProfile = getSubtreeProfileRecursive(rightChildId, 0, nodesMap, childrenMap, orientation, new Set(), externalCoUnionsMap, clusterExtraNodesMap);

    let maxOverlap = 0;
    for (const [d, leftBounds] of leftProfile.entries()) {
      if (rightProfile.has(d)) {
        const rightBounds = rightProfile.get(d)!;
        const overlap = (leftBounds.max + minGap) - rightBounds.min;
        if (overlap > maxOverlap) {
          maxOverlap = overlap;
        }
      }
    }

    if (maxOverlap > 0) {
      // Shift right child and all subsequent siblings recursively
      for (let j = i + 1; j < children.length; j++) {
        shiftSubtreeRecursive(children[j], maxOverlap, nodesMap, childrenMap, orientation, new Set(), externalCoUnionsMap, clusterExtraNodesMap);
      }
    }
  }
}

/**
 * Collision detection and clearance algorithm.
 * Prevents overlapping cards across sibling branches and eliminates cross-tree line intersections.
 */
export function detectAndResolveCollisions(
  nodes: PositionedNode[],
  lines: SVGLine[],
  coupleRelations: CoupleRelation[],
  orientation: 'vertical' | 'horizontal',
  minGap: number = 32
): {
  nodes: PositionedNode[];
  lines: SVGLine[];
  coupleRelations: CoupleRelation[];
  collisionsResolved: number;
} {
  let collisionsResolved = 0;

  // Group nodes by depth
  const depthMap = new Map<number, PositionedNode[]>();
  nodes.forEach((n) => {
    const d = n.depth ?? 0;
    if (!depthMap.has(d)) depthMap.set(d, []);
    depthMap.get(d)!.push(n);
  });

  const depths = Array.from(depthMap.keys()).sort((a, b) => a - b);

  depths.forEach((d) => {
    const layer = depthMap.get(d)!;
    if (orientation === 'vertical') {
      layer.sort((a, b) => a.x - b.x);
      for (let i = 0; i < layer.length - 1; i++) {
        const leftNode = layer[i];
        const rightNode = layer[i + 1];

        // Check if these two adjacent nodes are spouses of each other
        const leftSpouseIds = leftNode.member?.spouseIds || (leftNode.member?.spouseId ? [leftNode.member.spouseId] : []);
        const rightSpouseIds = rightNode.member?.spouseIds || (rightNode.member?.spouseId ? [rightNode.member.spouseId] : []);
        const isSpousePair =
          (leftNode.isSpouseNode && (leftNode.partnerId === rightNode.id || leftNode.partnerId === rightNode.member?.id)) ||
          (rightNode.isSpouseNode && (rightNode.partnerId === leftNode.id || rightNode.partnerId === leftNode.member?.id)) ||
          leftSpouseIds.includes(rightNode.id) ||
          (rightNode.member?.id && leftSpouseIds.includes(rightNode.member.id)) ||
          rightSpouseIds.includes(leftNode.id) ||
          (leftNode.member?.id && rightSpouseIds.includes(leftNode.member.id));

        const effectiveGap = isSpousePair ? SPOUSE_SPACING : minGap;
        const requiredX = leftNode.x + leftNode.width + effectiveGap;
        if (rightNode.x < requiredX) {
          const shift = requiredX - rightNode.x;
          collisionsResolved++;
          for (let j = i + 1; j < layer.length; j++) {
            layer[j].x += shift;
          }
        }
      }
    } else {
      layer.sort((a, b) => a.y - b.y);
      for (let i = 0; i < layer.length - 1; i++) {
        const topNode = layer[i];
        const bottomNode = layer[i + 1];

        // Check if these two adjacent nodes are spouses of each other
        const topSpouseIds = topNode.member?.spouseIds || (topNode.member?.spouseId ? [topNode.member.spouseId] : []);
        const bottomSpouseIds = bottomNode.member?.spouseIds || (bottomNode.member?.spouseId ? [bottomNode.member.spouseId] : []);
        const isSpousePair =
          (topNode.isSpouseNode && (topNode.partnerId === bottomNode.id || topNode.partnerId === bottomNode.member?.id)) ||
          (bottomNode.isSpouseNode && (bottomNode.partnerId === topNode.id || bottomNode.partnerId === topNode.member?.id)) ||
          topSpouseIds.includes(bottomNode.id) ||
          (bottomNode.member?.id && topSpouseIds.includes(bottomNode.member.id)) ||
          bottomSpouseIds.includes(topNode.id) ||
          (topNode.member?.id && bottomSpouseIds.includes(topNode.member.id));

        const effectiveGap = isSpousePair ? SPOUSE_SPACING : minGap;
        const requiredY = topNode.y + topNode.height + effectiveGap;
        if (bottomNode.y < requiredY) {
          const shift = requiredY - bottomNode.y;
          collisionsResolved++;
          for (let j = i + 1; j < layer.length; j++) {
            layer[j].y += shift;
          }
        }
      }
    }
  });

  // Re-synchronize couple relations with final node positions using calculateSpouseSVGPath
  const maxAllowedSpouseDist = orientation === 'vertical' ? 240 : 200;

  const sanitizedCoupleRelations = coupleRelations
    .map((rel) => {
      const m1 = nodes.find((n) => n.id === rel.m1Id);
      if (!m1) return null;

      // Prioritized lookup: 1. Exact m2Id node (distinct from m1), 2. Specific spouse proxy node (distinct from m1Id), 3. isSpouseNode for partner, 4. adjacent node
      let m2: PositionedNode | undefined = nodes.find((n) => n.id === rel.m2Id && n.id !== m1.id);
      if (!m2 && rel.spouseNodeId && rel.spouseNodeId !== rel.m1Id) {
        m2 = nodes.find((n) => n.id === rel.spouseNodeId);
      }
      if (!m2) {
        m2 = nodes.find(
          (n) =>
            n.isSpouseNode &&
            (n.partnerId === rel.m1Id || (m1.member?.id && n.partnerId === m1.member.id)) &&
            (n.member?.id === rel.m2Id || n.id.endsWith(`_${rel.m2Id}`))
        );
      }
      if (!m2) {
        // Only fallback to m2Id if it is directly adjacent to m1 (same generational row/col and close distance)
        m2 = nodes.find(
          (n) => n.id !== m1.id && (n.id === rel.m2Id || n.member?.id === rel.m2Id) && Math.hypot(n.x - m1.x, n.y - m1.y) < maxAllowedSpouseDist
        );
      }

      if (!m2) return null;

      // Strict adjacency check: couple cards must be in the same local cluster / generational level
      const dist = orientation === 'vertical' ? Math.abs(m2.x - m1.x) : Math.abs(m2.y - m1.y);
      const crossDist = orientation === 'vertical' ? Math.abs(m2.y - m1.y) : Math.abs(m2.x - m1.x);

      const m1SpCount = m1.member?.spouseIds?.length || (m1.member?.spouseId ? 1 : 0);
      const m2SpCount = m2.member?.spouseIds?.length || (m2.member?.spouseId ? 1 : 0);
      const maxClusterSpan = Math.max(m1SpCount, m2SpCount, 1);
      const isDirectClusterPair =
        (m2.isSpouseNode && (m2.partnerId === m1.id || (m1.member?.id && m2.partnerId === m1.member.id))) ||
        (m1.isSpouseNode && (m1.partnerId === m2.id || (m2.member?.id && m1.partnerId === m2.member.id)));
      const pairAllowedDist = isDirectClusterPair
        ? orientation === 'vertical'
          ? Math.max(maxAllowedSpouseDist, maxClusterSpan * (CARD_WIDTH + SPOUSE_SPACING) + 80)
          : Math.max(maxAllowedSpouseDist, maxClusterSpan * (CARD_HEIGHT + 20) + 80)
        : maxAllowedSpouseDist;

      // If cards are not in the same local cluster or on the same level, do NOT link them across the tree!
      if (dist > pairAllowedDist || crossDist > 40) {
        return null;
      }

      const spousePath = calculateSpouseSVGPath({
        node1: m1,
        node2: m2,
        orientation,
        isConsanguineous: rel.isConsanguineous,
        archOffset: rel.archOffset,
      });
      return {
        ...rel,
        spouseNodeId: m2.isSpouseNode ? m2.id : rel.spouseNodeId,
        x1: spousePath.startX,
        y1: spousePath.startY,
        x2: spousePath.endX,
        y2: spousePath.endY,
        heartX: spousePath.heartX,
        heartY: spousePath.heartY,
        pathData: spousePath.pathD,
        casingPathData: spousePath.casingPathD,
        childExitX: spousePath.childExitX,
        childExitY: spousePath.childExitY,
      };
    })
    .filter(Boolean) as CoupleRelation[];

  // Re-synchronize child-drop, parent-bridge, and child-connect lines after subtree spacing / collision shifts
  const nodeByIdForLines = new Map<string, PositionedNode>();
  nodes.forEach((n) => {
    nodeByIdForLines.set(n.id, n);
    if (!n.isSpouseNode && n.member?.id && !nodeByIdForLines.has(n.member.id)) {
      nodeByIdForLines.set(n.member.id, n);
    }
  });
  const relByIdForLines = new Map<string, CoupleRelation>();
  sanitizedCoupleRelations.forEach((r) => relByIdForLines.set(r.id, r));

  // Precompute child-connect coordinates per parentId so bridges & drops match exactly
  const connectCoordsByParent = new Map<string, number[]>();
  lines.forEach((line) => {
    if (line.type === 'child-connect' && line.childId) {
      const cNode = nodeByIdForLines.get(line.childId);
      if (cNode) {
        if (orientation === 'vertical') {
          const cx = cNode.x + cNode.width / 2;
          line.x1 = cx;
          line.x2 = cx;
          line.y2 = cNode.y;
          if (line.parentId) {
            if (!connectCoordsByParent.has(line.parentId)) connectCoordsByParent.set(line.parentId, []);
            connectCoordsByParent.get(line.parentId)!.push(cx);
          }
        } else {
          const cy = cNode.y + cNode.height / 2;
          line.y1 = cy;
          line.y2 = cy;
          line.x2 = cNode.x;
          if (line.parentId) {
            if (!connectCoordsByParent.has(line.parentId)) connectCoordsByParent.set(line.parentId, []);
            connectCoordsByParent.get(line.parentId)!.push(cy);
          }
        }
      }
    }
  });

  lines.forEach((line) => {
    if (line.type === 'child-drop' && line.parentId) {
      const rel = relByIdForLines.get(line.parentId);
      const pNode = !rel ? nodeByIdForLines.get(line.parentId) : undefined;
      if (orientation === 'vertical') {
        const dropX = rel
          ? (rel.heartX ?? (rel.x1 + rel.x2) / 2)
          : pNode
          ? pNode.x + pNode.width / 2
          : line.x1;
        line.x1 = dropX;
        line.x2 = dropX;
      } else {
        const dropY = rel
          ? (rel.heartY ?? (rel.y1 + rel.y2) / 2)
          : pNode
          ? pNode.y + pNode.height / 2
          : line.y1;
        line.y1 = dropY;
        line.y2 = dropY;
      }
    } else if (line.type === 'parent-bridge' && line.parentId) {
      const rel = relByIdForLines.get(line.parentId);
      const pNode = !rel ? nodeByIdForLines.get(line.parentId) : undefined;
      const childCoords = connectCoordsByParent.get(line.parentId) || [];
      if (childCoords.length > 0) {
        if (orientation === 'vertical') {
          const dropX = rel
            ? (rel.heartX ?? (rel.x1 + rel.x2) / 2)
            : pNode
            ? pNode.x + pNode.width / 2
            : childCoords[0];
          line.x1 = Math.min(dropX, ...childCoords);
          line.x2 = Math.max(dropX, ...childCoords);
        } else {
          const dropY = rel
            ? (rel.heartY ?? (rel.y1 + rel.y2) / 2)
            : pNode
            ? pNode.y + pNode.height / 2
            : childCoords[0];
          line.y1 = Math.min(dropY, ...childCoords);
          line.y2 = Math.max(dropY, ...childCoords);
        }
      }
    }
  });

  // Re-synchronize marriage lines with calculated spouse SVG paths
  const validMarriageLines: SVGLine[] = [];
  const validRelIds = new Set<string>();
  lines.forEach((line) => {
    if (line.type === 'marriage') {
      const matchRel = sanitizedCoupleRelations.find(
        (r) => (r.m1Id === line.m1Id && r.m2Id === line.m2Id) || (r.m1Id === line.m2Id && r.m2Id === line.m1Id)
      );
      if (matchRel) {
        line.x1 = matchRel.x1;
        line.y1 = matchRel.y1;
        line.x2 = matchRel.x2;
        line.y2 = matchRel.y2;
        line.heartX = matchRel.heartX;
        line.heartY = matchRel.heartY;
        line.pathData = matchRel.pathData;
        line.casingPathData = matchRel.casingPathData;
        line.archOffset = matchRel.archOffset;
        line.isDivorced = matchRel.isDivorced ?? line.isDivorced;
        validRelIds.add(line.id);
        validMarriageLines.push(line);
      } else {
        // If not matching a validated couple relation, discard to prevent lines to nowhere
        collisionsResolved++;
      }
    } else {
      validMarriageLines.push(line);
    }
  });

  // Extra safety filter: ensure no marriage line spans wildly across distant branches
  const validLines = validMarriageLines.filter((l) => {
    if (l.type === 'marriage') {
      const dist = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
      if (!validRelIds.has(l.id) || dist > 1400) {
        collisionsResolved++;
        return false;
      }
    }
    return true;
  });

  return {
    nodes,
    lines: validLines,
    coupleRelations: sanitizedCoupleRelations,
    collisionsResolved,
  };
}

export interface TreeLayoutSpacingOptions {
  horizontalSpacing?: number;
  verticalSpacing?: number;
}

export function calculateFamilyTreeLayout(
  members: Record<string, FamilyMember>,
  collapsedParentIds: Set<string> = new Set(),
  hiddenMemberIds: Set<string> = new Set(),
  levelHeight: number = DEFAULT_LEVEL_HEIGHT,
  orientation: 'vertical' | 'horizontal' = 'vertical',
  spacingOptions?: TreeLayoutSpacingOptions
): TreeLayoutResult {
  const rawVertical = spacingOptions?.verticalSpacing ?? levelHeight ?? DEFAULT_VERTICAL_NODE_SPACING;
  const rawHorizontal = spacingOptions?.horizontalSpacing ?? DEFAULT_HORIZONTAL_NODE_SPACING;
  const LEVEL_HEIGHT = Math.max(
    MIN_VERTICAL_NODE_SPACING,
    Math.min(MAX_VERTICAL_NODE_SPACING, Math.round(rawVertical))
  );
  const FAMILY_SPACING = Math.max(
    MIN_HORIZONTAL_NODE_SPACING,
    Math.min(MAX_HORIZONTAL_NODE_SPACING, Math.round(rawHorizontal))
  );
  const LEVEL_WIDTH = Math.max(185, 175 + FAMILY_SPACING);
  const SPOUSE_SPACING_Y = 20;
  const FAMILY_SPACING_Y = Math.max(
    18,
    Math.round(50 * (LEVEL_HEIGHT / DEFAULT_VERTICAL_NODE_SPACING))
  );

  // Normalize members map to ensure key === member.id and sanitize self-references
  const cleanMembers: Record<string, FamilyMember> = {};
  Object.values(members || {}).forEach((m) => {
    if (!m || !m.id) return;
    const sIds = Array.isArray(m.spouseIds) ? m.spouseIds.filter((id) => id && id !== m.id) : [];
    if (m.spouseId && m.spouseId !== m.id && !sIds.includes(m.spouseId)) {
      sIds.push(m.spouseId);
    }
    cleanMembers[m.id] = {
      ...m,
      fatherId: m.fatherId && m.fatherId !== m.id ? m.fatherId : undefined,
      motherId: m.motherId && m.motherId !== m.id ? m.motherId : undefined,
      spouseId: sIds[0] || undefined,
      spouseIds: sIds,
    };
  });

  // Ensure bidirectional spouse links across all spouseIds
  Object.values(cleanMembers).forEach((m) => {
    (m.spouseIds || []).forEach((sId) => {
      const sp = cleanMembers[sId];
      if (sp) {
        if (!sp.spouseIds) sp.spouseIds = [];
        if (!sp.spouseIds.includes(m.id)) sp.spouseIds.push(m.id);
        if (!sp.spouseId) sp.spouseId = m.id;
      }
    });
  });

  const nodes: PositionedNode[] = [];
  const lines: SVGLine[] = [];
  const coupleRelations: CoupleRelation[] = [];
  
  // Track visited nodes to prevent infinite loops in malformed trees
  const visited = new Set<string>();
  
  // Keep track of bounds to center the viewport
  let minX = 0;
  let maxX = CARD_WIDTH;
  let minY = 0;
  let maxY = CARD_HEIGHT;

  // Helper to safely add node without duplicates by exact node id
  const addNode = (node: PositionedNode) => {
    const existingIndex = nodes.findIndex((n) => n.id === node.id);
    if (existingIndex >= 0) {
      nodes[existingIndex] = node;
    } else {
      nodes.push(node);
    }
  };

  // Helper to safely add lines without duplicate IDs
  const addLine = (line: SVGLine) => {
    const existingIndex = lines.findIndex((l) => l.id === line.id);
    if (existingIndex >= 0) {
      lines[existingIndex] = line;
    } else {
      lines.push(line);
    }
  };

  // Helper to safely add couple relations without duplicate IDs
  const addCoupleRelation = (rel: CoupleRelation) => {
    const existingIndex = coupleRelations.findIndex((r) => r.id === rel.id);
    if (existingIndex >= 0) {
      coupleRelations[existingIndex] = rel;
    } else {
      coupleRelations.push(rel);
    }
  };

  // 1. Identify roots (members who have children or spouse but do NOT have parents listed in the tree)
  const roots: FamilyMember[] = [];
  const rootIds = new Set<string>();

  const addRoot = (m: FamilyMember) => {
    if (!rootIds.has(m.id)) {
      rootIds.add(m.id);
      roots.push(m);
    }
  };

  const isDivorcedPair = (a?: FamilyMember | null, b?: FamilyMember | null): boolean => {
    if (!a || !b) return false;
    return Boolean(
      (a.divorcedSpouseIds && a.divorcedSpouseIds.includes(b.id)) ||
      (b.divorcedSpouseIds && b.divorcedSpouseIds.includes(a.id))
    );
  };

  const getAllSpousesRaw = (m: FamilyMember): FamilyMember[] => {
    const ids = m.spouseIds && m.spouseIds.length > 0 ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
    return ids.map((id) => cleanMembers[id]).filter(Boolean);
  };

  const getActiveSpousesRaw = (m: FamilyMember): FamilyMember[] =>
    getAllSpousesRaw(m).filter((sp) => !isDivorcedPair(m, sp));

  Object.values(cleanMembers).forEach((m) => {
    const hasFather = Boolean(m.fatherId && cleanMembers[m.fatherId]);
    const hasMother = Boolean(m.motherId && cleanMembers[m.motherId]);
    
    // Candidate for root if no parents exist in members list
    if (!hasFather && !hasMother) {
      const allSpouses = getAllSpousesRaw(m);
      const activeSpouses = getActiveSpousesRaw(m);
      
      if (allSpouses.length > 0) {
        // If any spouse or co-spouse has parents in the tree, this member is connected to a descendant branch,
        // so 'm' (married into tree or external spouse) MUST NOT be a top-level root!
        const anySpouseOrCoSpouseHasParents = allSpouses.some((s) => {
          if ((s.fatherId && cleanMembers[s.fatherId]) || (s.motherId && cleanMembers[s.motherId])) return true;
          const coSpouseIds = (s.spouseIds || []).filter((id) => id !== m.id);
          return coSpouseIds.some((csId) => {
            const cs = cleanMembers[csId];
            return Boolean(cs && ((cs.fatherId && cleanMembers[cs.fatherId]) || (cs.motherId && cleanMembers[cs.motherId])));
          });
        });
        if (anySpouseOrCoSpouseHasParents) {
          return;
        }

        // Pick the best root hub:
        // If 'm' has active spouses, compete with active spouses; otherwise compete across all spouses so active remarried partner takes priority over lonely ex-spouse.
        const poolSpouses = activeSpouses.length > 0 ? activeSpouses : allSpouses;
        const candidates = [m, ...poolSpouses].filter(
          (cand) => !((cand.fatherId && cleanMembers[cand.fatherId]) || (cand.motherId && cleanMembers[cand.motherId]))
        );
        candidates.sort((a, b) => {
          const aActive = getActiveSpousesRaw(a).length;
          const bActive = getActiveSpousesRaw(b).length;
          if (bActive !== aActive) return bActive - aActive;
          const aCount = (a.spouseIds && a.spouseIds.length > 0 ? a.spouseIds.length : (a.spouseId ? 1 : 0));
          const bCount = (b.spouseIds && b.spouseIds.length > 0 ? b.spouseIds.length : (b.spouseId ? 1 : 0));
          if (bCount !== aCount) return bCount - aCount;
          if (a.gender !== b.gender) return a.gender === 'male' ? -1 : 1;
          return a.id.localeCompare(b.id);
        });

        const hub = candidates[0] || m;
        const hubActiveSpouses = getActiveSpousesRaw(hub);

        // Skip if the chosen hub or any of its active spouses is already anchored by an existing root cluster
        if (rootIds.has(hub.id) || hubActiveSpouses.some((s) => rootIds.has(s.id))) {
          return;
        }

        addRoot(hub);
        hubActiveSpouses.forEach((s) => rootIds.add(s.id));
        // Prevent a divorced rootless ex-spouse with no other active marriage from spawning as an extra root card
        getAllSpousesRaw(hub).forEach((s) => {
          if (isDivorcedPair(hub, s) && getActiveSpousesRaw(s).length === 0) {
            rootIds.add(s.id);
          }
        });
        return;
      }

      addRoot(m);
    }
  });

  // If no roots are found but there are members, take the first one
  if (roots.length === 0 && Object.keys(cleanMembers).length > 0) {
    addRoot(Object.values(cleanMembers)[0]);
  }

  // Current tracking indices
  let currentX = 50;
  let currentY = 50;

  // Track external spouses whose primary node ID (`curM.id`) has already been placed on the canvas
  // so subsequent marriages of an external multi-spouse cleanly use a proxy ID (`spouse_${memberId}_${curM.id}`)
  const renderedPrimaryExternalIds = new Set<string>();

  // Track children specifically laid out beneath each branch to prevent cross-tree subtree pollution
  const branchChildrenMap = new Map<string, string[]>();
  // Track external co-union partner branches anchored adjacent to a primary branch at matching depth
  // Track external co-union partner branches anchored adjacent to a primary branch at matching depth
  const externalCoUnionsMap = new Map<string, string[]>();
  // Track all spouse/co-spouse node IDs placed inside each member's marital cluster for atomic shifting & bounding
  const clusterExtraNodesMap = new Map<string, string[]>();
  // Track child root IDs suppressed behind collapsed parents so orphanGuard does not lay out collapsed subtrees
  const collapsedSubtreeRootChildIds: string[] = [];
  const suppressedByCollapse = new Set<string>();

  const hasParentsInTree = (m?: FamilyMember | null): boolean =>
    Boolean(m && ((m.fatherId && cleanMembers[m.fatherId]) || (m.motherId && cleanMembers[m.motherId])));

  const getAllSpousesOf = getAllSpousesRaw;
  const getSpousesOf = getActiveSpousesRaw;

  const isPrimarySpouseOver = (cand: FamilyMember, target: FamilyMember): boolean =>
    (cand.gender === 'male' && target.gender !== 'male') ||
    (cand.gender === target.gender && cand.id < target.id);

  const getInTreePrimarySpouses = (m: FamilyMember): FamilyMember[] => {
    if (!hasParentsInTree(m)) return [];
    return getSpousesOf(m).filter((sp) => hasParentsInTree(sp) && isPrimarySpouseOver(sp, m));
  };

  const canConsolidateExternalCoSpouseUnderHost = (
    viaSpouse: FamilyMember,
    coSpouse: FamilyMember
  ): boolean => {
    if (hasParentsInTree(coSpouse)) return false;
    const primaryHosts = getInTreePrimarySpouses(viaSpouse);
    if (primaryHosts.length === 0) return false;
    return getSpousesOf(coSpouse).every((p) => p.id === viaSpouse.id || !hasParentsInTree(p));
  };

  // Find children of a member (or couple/cluster), sorted by age (Oldest to Youngest from Right to Left)
  const getChildrenOf = (
    parent1Id: string,
    localSpouseIds: string[] = [],
    deferredSpouseIds: string[] = [],
    exclusiveOnly = false,
    proxySpouseIds: Set<string> = new Set(),
    separateDeferredBranchCount = 0,
    attachedCoSpouseIds: Set<string> = new Set(),
    attachedCoSpouseSetBySpouse: Map<string, Set<string>> = new Map(),
    hostedSingleParentSpouseIds: Set<string> = new Set()
  ): FamilyMember[] => {
    const validLocalSpouseSet = new Set<string>(localSpouseIds.filter(Boolean));
    const deferredSpouseSet = new Set<string>(deferredSpouseIds.filter(Boolean));

    const list = Object.values(cleanMembers).filter((m) => {
      const isParent1Father = m.fatherId === parent1Id;
      const isParent1Mother = m.motherId === parent1Id;

      if (exclusiveOnly) {
        // Native node whose spouse(s) are all rendered in their own lineage branches:
        // Only render children exclusively detached to parent1 (e.g., isNotFromSpouse: true)
        // or whose other parent does NOT belong to a deferred spouse branch.
        if (!isParent1Father && !isParent1Mother) return false;
        const otherParentId = isParent1Father ? m.motherId : m.fatherId;
        if (m.isNotFromSpouse) {
          return !otherParentId || !deferredSpouseSet.has(otherParentId);
        }
        if (!otherParentId) {
          // Single-parent child: if parent1 has deferred spouses, keep unassigned here only when ambiguous across 2+ separate branches
          return separateDeferredBranchCount !== 1;
        }
        return !deferredSpouseSet.has(otherParentId) && !cleanMembers[otherParentId];
      }

      // 1. Direct child of parent1 (fatherId or motherId matches)
      if (isParent1Father || isParent1Mother) {
        const otherParentId = isParent1Father ? m.motherId : m.fatherId;
        // If other parent is rendered as the primary partner in another native branch, skip here to avoid duplication
        if (otherParentId && deferredSpouseSet.has(otherParentId)) {
          return false;
        }
        return true;
      }

      // 2. Child of one of the local spouses (or their consolidated external co-spouses) rendered adjacent to parent1
      if (validLocalSpouseSet.size > 0) {
        if (m.motherId && validLocalSpouseSet.has(m.motherId)) {
          const isAttachedCoFather = Boolean(
            m.fatherId && attachedCoSpouseSetBySpouse.get(m.motherId)?.has(m.fatherId)
          );
          // NEVER steal a child whose father is a DIFFERENT existing member in the tree (unless attached right here as co-spouse)
          if (m.fatherId && m.fatherId !== parent1Id && !isAttachedCoFather && cleanMembers[m.fatherId]) {
            return false;
          }
          // NEVER pull a spouse's isNotFromSpouse child into parent1's branch (whether external or internal)!
          if (m.isNotFromSpouse && m.fatherId !== parent1Id) {
            return false;
          }
          const motherSpCount = cleanMembers[m.motherId]?.spouseIds?.length || 0;
          // If this spouse has multiple marriages across separate branches, do not duplicate unassigned single-parent children here
          if (
            !m.fatherId &&
            motherSpCount > 1 &&
            proxySpouseIds.has(m.motherId) &&
            !hostedSingleParentSpouseIds.has(m.motherId)
          ) {
            return false;
          }
          if (!m.fatherId || m.fatherId === parent1Id || isAttachedCoFather) {
            return true;
          }
        }
        if (m.fatherId && validLocalSpouseSet.has(m.fatherId)) {
          const isAttachedCoMother = Boolean(
            m.motherId && attachedCoSpouseSetBySpouse.get(m.fatherId)?.has(m.motherId)
          );
          // NEVER steal a child whose mother is a DIFFERENT existing member in the tree (unless attached right here as co-spouse)
          if (m.motherId && m.motherId !== parent1Id && !isAttachedCoMother && cleanMembers[m.motherId]) {
            return false;
          }
          // NEVER pull a spouse's isNotFromSpouse child into parent1's branch (whether external or internal)!
          if (m.isNotFromSpouse && m.motherId !== parent1Id) {
            return false;
          }
          const fatherSpCount = cleanMembers[m.fatherId]?.spouseIds?.length || 0;
          if (
            !m.motherId &&
            fatherSpCount > 1 &&
            proxySpouseIds.has(m.fatherId) &&
            !hostedSingleParentSpouseIds.has(m.fatherId)
          ) {
            return false;
          }
          if (!m.motherId || m.motherId === parent1Id || isAttachedCoMother) {
            return true;
          }
        }
      }

      // 3. Single-parent child of an external co-spouse consolidated directly into this cluster
      if (attachedCoSpouseIds.size > 0 && !m.isNotFromSpouse) {
        if (m.fatherId && attachedCoSpouseIds.has(m.fatherId) && (!m.motherId || !cleanMembers[m.motherId])) {
          return true;
        }
        if (m.motherId && attachedCoSpouseIds.has(m.motherId) && (!m.fatherId || !cleanMembers[m.fatherId])) {
          return true;
        }
      }
      return false;
    });

    return sortChildrenByAgeRTL(list, orientation);
  };

  /**
   * Recursively lay out a branch of the family tree
   */
  function layoutFamilyBranch(memberId: string, depth: number): number {
    if (visited.has(memberId)) {
      const existing = nodes.find((n) => n.id === memberId);
      if (orientation === 'horizontal') {
        return existing ? existing.y + CARD_HEIGHT / 2 : currentY;
      }
      return existing ? existing.x + CARD_WIDTH / 2 : currentX;
    }

    visited.add(memberId);
    const member = cleanMembers[memberId];
    if (!member) return orientation === 'horizontal' ? currentY : currentX;

    const allActiveSpouses = getSpousesOf(member);
    const memberHasParentsInTree = hasParentsInTree(member);

    // Partition ONLY active (non-divorced) spouses for visual placement:
    // divorced spouses are NOT placed next to the person in the tree diagram.
    // However, if a divorced ex-spouse also has parents in the tree and is patrilineally primary,
    // still defer shared children to that ex-spouse's branch so children aren't duplicated or misplaced.
    const inTreeDeferredSpouses: FamilyMember[] = [];
    const localSpouses: FamilyMember[] = [];
    const deferredSpouses: FamilyMember[] = [];

    allActiveSpouses.forEach((sp) => {
      const spHasParents = hasParentsInTree(sp);
      if (memberHasParentsInTree && spHasParents && isPrimarySpouseOver(sp, member)) {
        inTreeDeferredSpouses.push(sp);
        deferredSpouses.push(sp);
        return;
      }
      localSpouses.push(sp);
    });

    getAllSpousesOf(member).forEach((sp) => {
      if (!isDivorcedPair(member, sp)) return;
      if (memberHasParentsInTree && hasParentsInTree(sp) && isPrimarySpouseOver(sp, member)) {
        inTreeDeferredSpouses.push(sp);
        deferredSpouses.push(sp);
      }
    });

    if (memberHasParentsInTree && inTreeDeferredSpouses.length > 0) {
      for (let i = localSpouses.length - 1; i >= 0; i--) {
        const sp = localSpouses[i];
        if (canConsolidateExternalCoSpouseUnderHost(member, sp)) {
          deferredSpouses.push(sp);
          localSpouses.splice(i, 1);
        }
      }
    }

    const spouses = localSpouses;
    const localSpouseIds = localSpouses.map((s) => s.id);
    const deferredSpouseIds = deferredSpouses.map((s) => s.id);
    const spouse = spouses[0];

    const spousesWithParentsIds = new Set<string>();
    const proxySpouseIds = new Set<string>();

    localSpouses.forEach((sp) => {
      if (hasParentsInTree(sp)) {
        spousesWithParentsIds.add(sp.id);
        proxySpouseIds.add(sp.id);
      } else {
        // External spouse: first placement owns `sp.id` (primary); any second marriage in another branch uses a proxy ID
        if (renderedPrimaryExternalIds.has(sp.id) || visited.has(sp.id)) {
          proxySpouseIds.add(sp.id);
        } else {
          renderedPrimaryExternalIds.add(sp.id);
          visited.add(sp.id);
        }
      }
    });

    // Claim any external co-spouses of a proxy local spouse when `member` is that spouse's first in-tree primary host
    const coSpouseLinks: Array<{ viaSpouseId: string; coSpouse: FamilyMember }> = [];
    const attachedCoSpouses: FamilyMember[] = [];
    const attachedCoSpouseIds = new Set<string>();
    const attachedCoSpouseSetBySpouse = new Map<string, Set<string>>();
    const hostedSingleParentSpouseIds = new Set<string>();

    localSpouses.forEach((sp) => {
      if (!hasParentsInTree(sp)) return;
      const spPrimaryHosts = getInTreePrimarySpouses(sp);
      if (spPrimaryHosts[0]?.id !== memberId) return;

      const spCoSpouses = getSpousesOf(sp).filter(
        (co) => co.id !== memberId && canConsolidateExternalCoSpouseUnderHost(sp, co)
      );
      spCoSpouses.forEach((co) => {
        if (renderedPrimaryExternalIds.has(co.id) || visited.has(co.id)) return;
        renderedPrimaryExternalIds.add(co.id);
        visited.add(co.id);
        coSpouseLinks.push({ viaSpouseId: sp.id, coSpouse: co });
        attachedCoSpouses.push(co);
        attachedCoSpouseIds.add(co.id);
        if (!attachedCoSpouseSetBySpouse.has(sp.id)) {
          attachedCoSpouseSetBySpouse.set(sp.id, new Set<string>());
        }
        attachedCoSpouseSetBySpouse.get(sp.id)!.add(co.id);
      });

      if (spPrimaryHosts.length === 1) {
        hostedSingleParentSpouseIds.add(sp.id);
      }
    });

    const hasSpouse = spouses.length > 0 || coSpouseLinks.length > 0;
    const spouseHasParentsInTree = spousesWithParentsIds.size > 0;
    const isConsanguineousCouple = Boolean(
      hasSpouse && spouseHasParentsInTree && memberHasParentsInTree
    );

    // Local spouses belong to THIS branch; deferred spouses are rendered in their own native/host branches
    const shouldRenderSpouseAndChildrenHere = localSpouses.length > 0 || deferredSpouses.length === 0;

    const actualChildren = shouldRenderSpouseAndChildrenHere
      ? getChildrenOf(
          memberId,
          localSpouseIds,
          deferredSpouseIds,
          false,
          proxySpouseIds,
          inTreeDeferredSpouses.length,
          attachedCoSpouseIds,
          attachedCoSpouseSetBySpouse,
          hostedSingleParentSpouseIds
        )
      : getChildrenOf(
          memberId,
          [],
          deferredSpouseIds,
          true,
          proxySpouseIds,
          inTreeDeferredSpouses.length,
          attachedCoSpouseIds,
          attachedCoSpouseSetBySpouse,
          hostedSingleParentSpouseIds
        );
    const isCollapsed =
      collapsedParentIds.has(memberId) ||
      localSpouseIds.some((sId) => collapsedParentIds.has(sId)) ||
      attachedCoSpouses.some((co) => collapsedParentIds.has(co.id));

    if (isCollapsed && actualChildren.length > 0) {
      actualChildren.forEach((c) => collapsedSubtreeRootChildIds.push(c.id));
    }

    let children = isCollapsed ? [] : actualChildren;
    const hasExclusiveDetachedChild = children.some((c) => Boolean(c.isNotFromSpouse));
    if (children.length > 1 && hasSpouse) {
      const baseOrdered = orderClusterPersons(member, spouses);
      const orderedMembers = [...baseOrdered];
      if (coSpouseLinks.length > 0) {
        const seenOrd = new Set(orderedMembers.map((p) => p.id));
        const byVia = new Map<string, FamilyMember[]>();
        coSpouseLinks.forEach(({ viaSpouseId, coSpouse }) => {
          if (seenOrd.has(coSpouse.id)) return;
          seenOrd.add(coSpouse.id);
          if (!byVia.has(viaSpouseId)) byVia.set(viaSpouseId, []);
          byVia.get(viaSpouseId)!.push(coSpouse);
        });
        byVia.forEach((coList, viaId) => {
          const vIdx = orderedMembers.findIndex((p) => p.id === viaId);
          const mIdx = orderedMembers.findIndex((p) => p.id === memberId);
          if (vIdx < 0) orderedMembers.push(...coList);
          else if (vIdx >= mIdx) orderedMembers.splice(vIdx + 1, 0, ...coList);
          else orderedMembers.splice(vIdx, 0, ...coList);
        });
      }

      // Only split children into spouse-pair buckets when there are multiple spouses (3+ cluster members)
      // or an explicit detached child (isNotFromSpouse). For a single couple, keep all joint children
      // together—even if motherId/fatherId was omitted on some records—so RTL age sorting applies across all siblings.
      if (orderedMembers.length > 2 || hasExclusiveDetachedChild) {
        const getChildSlotScore = (c: FamilyMember): number => {
          if (!c.isNotFromSpouse) {
            // Check if child belongs to ANY married pair (slotI, slotJ) in orderedMembers
            for (let i = 0; i < orderedMembers.length; i++) {
              for (let j = i + 1; j < orderedMembers.length; j++) {
                const idA = orderedMembers[i].id;
                const idB = orderedMembers[j].id;
                const matchAB =
                  (c.motherId === idA && c.fatherId === idB) ||
                  (c.motherId === idB && c.fatherId === idA);
                if (matchAB) {
                  return (i + j) / 2;
                }
              }
            }
            // For a single couple (length === 2), non-detached children missing one parent ID still belong to the couple slot (0.5)
            if (orderedMembers.length === 2) {
              return 0.5;
            }
          }
          // Then check if child belongs exclusively/single-parent to one of the ordered members
          for (let i = 0; i < orderedMembers.length; i++) {
            const p = orderedMembers[i].id;
            if (c.motherId === p || c.fatherId === p) {
              return i;
            }
          }
          return orderedMembers.length / 2;
        };

        // Group children by slot score, sort each group by age RTL, then concatenate
        const scoreMap = new Map<number, FamilyMember[]>();
        children.forEach((c) => {
          const s = getChildSlotScore(c);
          if (!scoreMap.has(s)) scoreMap.set(s, []);
          scoreMap.get(s)!.push(c);
        });

        const sortedScores = Array.from(scoreMap.keys()).sort((a, b) => a - b);
        children = [];
        sortedScores.forEach((s) => {
          const group = scoreMap.get(s)!;
          children.push(...sortChildrenByAgeRTL(group, orientation));
        });
      } else {
        children = sortChildrenByAgeRTL(children, orientation);
      }
    }
    children = children.filter((c) => !visited.has(c.id));
    branchChildrenMap.set(memberId, children.map((c) => c.id));

    if (orientation === 'horizontal') {
      let branchMidpoint = currentY;

      if (children.length > 0) {
        const childMidpoints: number[] = [];
        const startYForChildren = currentY;

        children.forEach((child, idx) => {
          if (idx > 0) {
            currentY += FAMILY_SPACING_Y;
          }
          const childMid = layoutFamilyBranch(child.id, depth + 1);
          childMidpoints.push(childMid);
        });

        const layoutRes = calculateSpouseAndChildrenPositions({
          member,
          spouse,
          spouses,
          children,
          childMidpoints,
          depth,
          currentCoord: currentY,
          startCoordForChildren: startYForChildren,
          orientation: 'horizontal',
          isConsanguineousCouple,
          spouseHasParentsInTree,
          shouldRenderSpouseAndChildrenHere,
          isCollapsed,
          cardWidth: CARD_WIDTH,
          cardHeight: CARD_HEIGHT,
          spouseSpacing: SPOUSE_SPACING,
          spouseSpacingY: SPOUSE_SPACING_Y,
          levelHeight: LEVEL_HEIGHT,
          levelWidth: LEVEL_WIDTH,
          memberHasParentsInTree,
          spousesWithParentsIds,
          proxySpouseIds,
          coSpouseLinks,
          actualHasChildren: actualChildren.length > 0,
        });

        addNode(layoutRes.memberNode);
        if (layoutRes.spouseNodes && layoutRes.spouseNodes.length > 0) {
          layoutRes.spouseNodes.forEach(addNode);
          clusterExtraNodesMap.set(memberId, layoutRes.spouseNodes.map((n) => n.id));
        } else if (layoutRes.spouseNode) {
          addNode(layoutRes.spouseNode);
          clusterExtraNodesMap.set(memberId, [layoutRes.spouseNode.id]);
        }
        if (layoutRes.coupleRelations && layoutRes.coupleRelations.length > 0) {
          layoutRes.coupleRelations.forEach(addCoupleRelation);
        } else if (layoutRes.coupleRelation) {
          addCoupleRelation(layoutRes.coupleRelation);
        }
        if (layoutRes.marriageLines && layoutRes.marriageLines.length > 0) {
          layoutRes.marriageLines.forEach(addLine);
        } else if (layoutRes.marriageLine) {
          addLine(layoutRes.marriageLine);
        }
        if (layoutRes.dropLine) addLine(layoutRes.dropLine);
        if (layoutRes.bridgeLine) addLine(layoutRes.bridgeLine);
        layoutRes.childConnectLines.forEach(addLine);

        branchMidpoint = layoutRes.branchMidpoint;
        currentY = Math.max(currentY, layoutRes.nextCoord);
      } else {
        const layoutRes = calculateSpouseAndChildrenPositions({
          member,
          spouse,
          spouses,
          children: [],
          childMidpoints: [],
          depth,
          currentCoord: currentY,
          startCoordForChildren: currentY,
          orientation: 'horizontal',
          isConsanguineousCouple,
          spouseHasParentsInTree,
          shouldRenderSpouseAndChildrenHere,
          isCollapsed,
          cardWidth: CARD_WIDTH,
          cardHeight: CARD_HEIGHT,
          spouseSpacing: SPOUSE_SPACING,
          spouseSpacingY: SPOUSE_SPACING_Y,
          levelHeight: LEVEL_HEIGHT,
          levelWidth: LEVEL_WIDTH,
          memberHasParentsInTree,
          spousesWithParentsIds,
          proxySpouseIds,
          coSpouseLinks,
          actualHasChildren: actualChildren.length > 0,
        });

        addNode(layoutRes.memberNode);
        if (layoutRes.spouseNodes && layoutRes.spouseNodes.length > 0) {
          layoutRes.spouseNodes.forEach(addNode);
          clusterExtraNodesMap.set(memberId, layoutRes.spouseNodes.map((n) => n.id));
        } else if (layoutRes.spouseNode) {
          addNode(layoutRes.spouseNode);
          clusterExtraNodesMap.set(memberId, [layoutRes.spouseNode.id]);
        }
        if (layoutRes.coupleRelations && layoutRes.coupleRelations.length > 0) {
          layoutRes.coupleRelations.forEach(addCoupleRelation);
        } else if (layoutRes.coupleRelation) {
          addCoupleRelation(layoutRes.coupleRelation);
        }
        if (layoutRes.marriageLines && layoutRes.marriageLines.length > 0) {
          layoutRes.marriageLines.forEach(addLine);
        } else if (layoutRes.marriageLine) {
          addLine(layoutRes.marriageLine);
        }

        branchMidpoint = layoutRes.branchMidpoint;
        currentY = layoutRes.nextCoord + FAMILY_SPACING_Y;
      }

      if (!isCollapsed) {
        [...localSpouses, ...attachedCoSpouses].forEach((sp) => {
          const spHasParents = hasParentsInTree(sp);
          if (spHasParents || proxySpouseIds.has(sp.id)) return;
          getSpousesOf(sp).forEach((coSp) => {
            const coId = coSp.id;
            if (!coId || coId === memberId || visited.has(coId)) return;
            if (hasParentsInTree(coSp)) return;
            const coHasInsideSpouse = getSpousesOf(coSp).some((p) => hasParentsInTree(p));
            if (!coHasInsideSpouse) {
              currentY += FAMILY_SPACING_Y;
              if (!externalCoUnionsMap.has(memberId)) externalCoUnionsMap.set(memberId, []);
              externalCoUnionsMap.get(memberId)!.push(coSp.id);
              layoutFamilyBranch(coSp.id, depth);
            }
          });
        });
      }

      return branchMidpoint;
    } else {
      // VERTICAL ORIENTATION (Default)
      let branchMidpoint = currentX;

      if (children.length > 0) {
        const childMidpoints: number[] = [];
        const startXForChildren = currentX;

        children.forEach((child, idx) => {
          if (idx > 0) {
            currentX += FAMILY_SPACING;
          }
          const childMid = layoutFamilyBranch(child.id, depth + 1);
          childMidpoints.push(childMid);
        });

        const layoutRes = calculateSpouseAndChildrenPositions({
          member,
          spouse,
          spouses,
          children,
          childMidpoints,
          depth,
          currentCoord: currentX,
          startCoordForChildren: startXForChildren,
          orientation: 'vertical',
          isConsanguineousCouple,
          spouseHasParentsInTree,
          shouldRenderSpouseAndChildrenHere,
          isCollapsed,
          cardWidth: CARD_WIDTH,
          cardHeight: CARD_HEIGHT,
          spouseSpacing: SPOUSE_SPACING,
          spouseSpacingY: SPOUSE_SPACING_Y,
          levelHeight: LEVEL_HEIGHT,
          levelWidth: LEVEL_WIDTH,
          memberHasParentsInTree,
          spousesWithParentsIds,
          proxySpouseIds,
          coSpouseLinks,
          actualHasChildren: actualChildren.length > 0,
        });

        addNode(layoutRes.memberNode);
        if (layoutRes.spouseNodes && layoutRes.spouseNodes.length > 0) {
          layoutRes.spouseNodes.forEach(addNode);
          clusterExtraNodesMap.set(memberId, layoutRes.spouseNodes.map((n) => n.id));
        } else if (layoutRes.spouseNode) {
          addNode(layoutRes.spouseNode);
          clusterExtraNodesMap.set(memberId, [layoutRes.spouseNode.id]);
        }
        if (layoutRes.coupleRelations && layoutRes.coupleRelations.length > 0) {
          layoutRes.coupleRelations.forEach(addCoupleRelation);
        } else if (layoutRes.coupleRelation) {
          addCoupleRelation(layoutRes.coupleRelation);
        }
        if (layoutRes.marriageLines && layoutRes.marriageLines.length > 0) {
          layoutRes.marriageLines.forEach(addLine);
        } else if (layoutRes.marriageLine) {
          addLine(layoutRes.marriageLine);
        }
        if (layoutRes.dropLine) addLine(layoutRes.dropLine);
        if (layoutRes.bridgeLine) addLine(layoutRes.bridgeLine);
        layoutRes.childConnectLines.forEach(addLine);

        branchMidpoint = layoutRes.branchMidpoint;
        currentX = Math.max(currentX, layoutRes.nextCoord);
      } else {
        const layoutRes = calculateSpouseAndChildrenPositions({
          member,
          spouse,
          spouses,
          children: [],
          childMidpoints: [],
          depth,
          currentCoord: currentX,
          startCoordForChildren: currentX,
          orientation: 'vertical',
          isConsanguineousCouple,
          spouseHasParentsInTree,
          shouldRenderSpouseAndChildrenHere,
          isCollapsed,
          cardWidth: CARD_WIDTH,
          cardHeight: CARD_HEIGHT,
          spouseSpacing: SPOUSE_SPACING,
          spouseSpacingY: SPOUSE_SPACING_Y,
          levelHeight: LEVEL_HEIGHT,
          levelWidth: LEVEL_WIDTH,
          memberHasParentsInTree,
          spousesWithParentsIds,
          proxySpouseIds,
          coSpouseLinks,
          actualHasChildren: actualChildren.length > 0,
        });

        addNode(layoutRes.memberNode);
        if (layoutRes.spouseNodes && layoutRes.spouseNodes.length > 0) {
          layoutRes.spouseNodes.forEach(addNode);
          clusterExtraNodesMap.set(memberId, layoutRes.spouseNodes.map((n) => n.id));
        } else if (layoutRes.spouseNode) {
          addNode(layoutRes.spouseNode);
          clusterExtraNodesMap.set(memberId, [layoutRes.spouseNode.id]);
        }
        if (layoutRes.coupleRelations && layoutRes.coupleRelations.length > 0) {
          layoutRes.coupleRelations.forEach(addCoupleRelation);
        } else if (layoutRes.coupleRelation) {
          addCoupleRelation(layoutRes.coupleRelation);
        }
        if (layoutRes.marriageLines && layoutRes.marriageLines.length > 0) {
          layoutRes.marriageLines.forEach(addLine);
        } else if (layoutRes.marriageLine) {
          addLine(layoutRes.marriageLine);
        }

        branchMidpoint = layoutRes.branchMidpoint;
        currentX = layoutRes.nextCoord + FAMILY_SPACING;
      }

      if (!isCollapsed) {
        [...localSpouses, ...attachedCoSpouses].forEach((sp) => {
          const spHasParents = hasParentsInTree(sp);
          if (spHasParents || proxySpouseIds.has(sp.id)) return;
          getSpousesOf(sp).forEach((coSp) => {
            const coId = coSp.id;
            if (!coId || coId === memberId || visited.has(coId)) return;
            if (hasParentsInTree(coSp)) return;
            const coHasInsideSpouse = getSpousesOf(coSp).some((p) => hasParentsInTree(p));
            if (!coHasInsideSpouse) {
              currentX += FAMILY_SPACING;
              if (!externalCoUnionsMap.has(memberId)) externalCoUnionsMap.set(memberId, []);
              externalCoUnionsMap.get(memberId)!.push(coSp.id);
              layoutFamilyBranch(coSp.id, depth);
            }
          });
        });
      }

      return branchMidpoint;
    }
  }

  // Precompute biological (parent-child only) ancestral depths & weakly connected blood components
  // so primary deep lineages lay out first and smaller in-law/external paternal roots align
  // directly to their married partner's generation rather than starting at depth 0.
  const childrenByParent = new Map<string, string[]>();
  const parentsByChild = new Map<string, string[]>();
  Object.values(cleanMembers).forEach((m) => {
    const pList: string[] = [];
    if (m.fatherId && cleanMembers[m.fatherId]) pList.push(m.fatherId);
    if (m.motherId && cleanMembers[m.motherId]) pList.push(m.motherId);
    if (pList.length > 0) {
      parentsByChild.set(m.id, pList);
      pList.forEach((pId) => {
        if (!childrenByParent.has(pId)) childrenByParent.set(pId, []);
        childrenByParent.get(pId)!.push(m.id);
      });
    }
  });

  const ancDepthMemo = new Map<string, number>();
  const getAncestralDepth = (id: string, stack = new Set<string>()): number => {
    if (ancDepthMemo.has(id)) return ancDepthMemo.get(id)!;
    if (stack.has(id)) return 0;
    stack.add(id);
    const pList = parentsByChild.get(id) || [];
    let maxP = 0;
    for (const pId of pList) {
      maxP = Math.max(maxP, getAncestralDepth(pId, stack) + 1);
    }
    stack.delete(id);
    ancDepthMemo.set(id, maxP);
    return maxP;
  };
  Object.keys(cleanMembers).forEach((id) => getAncestralDepth(id));

  // Compute downward subtree height & size per root (not merged weakly-connected component)
  // so auxiliary/in-law roots whose descendants marry or co-parent into the main trunk
  // are still sorted after the primary trunk and aligned to their partner's generation.
  const rootDownStatsCache = new Map<string, { maxHeight: number; downSize: number }>();
  const getRootDownStats = (rootId: string): { maxHeight: number; downSize: number } => {
    const cached = rootDownStatsCache.get(rootId);
    if (cached) return cached;
    const dist = new Map<string, number>();
    const q: Array<[string, number]> = [[rootId, 0]];
    dist.set(rootId, 0);
    let maxHeight = 0;
    let idx = 0;
    while (idx < q.length) {
      const [curId, d] = q[idx++];
      if (d > maxHeight) maxHeight = d;
      const kids = childrenByParent.get(curId) || [];
      for (const kId of kids) {
        const nextD = d + 1;
        if (!dist.has(kId) || (dist.get(kId)! < nextD && nextD <= Object.keys(cleanMembers).length)) {
          dist.set(kId, nextD);
          q.push([kId, nextD]);
        }
      }
    }
    const stat = { maxHeight, downSize: dist.size };
    rootDownStatsCache.set(rootId, stat);
    return stat;
  };

  let primaryRootMaxHeight = 0;
  roots.forEach((r) => {
    const st = getRootDownStats(r.id);
    if (st.maxHeight > primaryRootMaxHeight) {
      primaryRootMaxHeight = st.maxHeight;
    }
  });

  // Sort roots: deepest/largest downward lineage trunks first, then auxiliary/in-law roots
  const ageSortedRoots = sortChildrenByAgeRTL(roots, orientation);
  const sortedRoots = [...ageSortedRoots].sort((a, b) => {
    const statA = getRootDownStats(a.id);
    const statB = getRootDownStats(b.id);
    if (statB.maxHeight !== statA.maxHeight) return statB.maxHeight - statA.maxHeight;
    if (statB.downSize !== statA.downSize) return statB.downSize - statA.downSize;
    return 0;
  });

  const computeAlignedRootDepth = (rootMember: FamilyMember): number => {
    const stat = getRootDownStats(rootMember.id);
    if (primaryRootMaxHeight <= 2) return 0;
    // Do not shift another independent primary lineage trunk whose own height is close to the main trunk
    if (stat.maxHeight >= primaryRootMaxHeight * 0.5) {
      return 0;
    }

    // BFS downward from rootMember to find relative depth of each descendant
    const relDepth = new Map<string, number>();
    const q: string[] = [rootMember.id];
    relDepth.set(rootMember.id, 0);
    const maxNodesLimit = Object.keys(cleanMembers).length;
    let idx = 0;
    while (idx < q.length) {
      const curId = q[idx++];
      const curD = relDepth.get(curId) ?? 0;
      if (curD >= maxNodesLimit) continue;
      const kids = childrenByParent.get(curId) || [];
      for (const kId of kids) {
        const nextD = curD + 1;
        if (!relDepth.has(kId) || relDepth.get(kId)! < nextD) {
          relDepth.set(kId, nextD);
          q.push(kId);
        }
      }
    }

    let bestAlignedDepth: number | null = null;
    let bestDOffset = Number.POSITIVE_INFINITY;
    let bestRefPlacedDepth = -1;
    const findPlaced = (id: string) =>
      nodes.find((n) => !n.isSpouseNode && (n.id === id || n.member?.id === id)) ||
      nodes.find((n) => n.member?.id === id);

    const considerCandidate = (dOffset: number, refDepth: number) => {
      if (refDepth < dOffset) return;
      if (dOffset < bestDOffset || (dOffset === bestDOffset && refDepth > bestRefPlacedDepth)) {
        bestDOffset = dOffset;
        bestRefPlacedDepth = refDepth;
        bestAlignedDepth = Math.max(0, refDepth - dOffset);
      }
    };

    for (const [descId, dOffset] of relDepth.entries()) {
      const desc = cleanMembers[descId];
      if (!desc) continue;

      // 1) If this descendant was already placed in an earlier branch
      const selfPlaced = findPlaced(descId);
      if (selfPlaced && selfPlaced.depth !== undefined) {
        considerCandidate(dOffset, selfPlaced.depth);
      }

      // 2) Partners (spouses + co-parents of shared children) placed outside this root's subtree
      const partnerIds = new Set<string>();
      (desc.spouseIds || []).forEach((sid) => { if (sid) partnerIds.add(sid); });
      if (desc.spouseId) partnerIds.add(desc.spouseId);
      const kids = childrenByParent.get(descId) || [];
      kids.forEach((kId) => {
        const kid = cleanMembers[kId];
        if (!kid) return;
        if (kid.fatherId && kid.fatherId !== descId) partnerIds.add(kid.fatherId);
        if (kid.motherId && kid.motherId !== descId) partnerIds.add(kid.motherId);
      });

      for (const pid of partnerIds) {
        if (relDepth.has(pid)) continue;
        const partnerNode = findPlaced(pid);
        if (partnerNode && partnerNode.depth !== undefined) {
          considerCandidate(dOffset, partnerNode.depth);
        }
      }

      // 3) Co-parent of this descendant (e.g., child's mother already placed at depth P -> child at P+1)
      [desc.fatherId, desc.motherId].forEach((opId) => {
        if (!opId || relDepth.has(opId)) return;
        const otherParentNode = findPlaced(opId);
        if (otherParentNode && otherParentNode.depth !== undefined) {
          considerCandidate(dOffset, otherParentNode.depth + 1);
        }
      });
    }

    return bestAlignedDepth !== null ? bestAlignedDepth : 0;
  };

  // Helper to mark an entire collapsed subtree (and its exclusive external spouses) as suppressed
  const markSuppressedFrom = (seedIds: string[]) => {
    const q: string[] = [...seedIds];
    let qIdx = 0;
    while (qIdx < q.length && qIdx < 10000) {
      const curId = q[qIdx++];
      if (!curId || visited.has(curId) || suppressedByCollapse.has(curId)) continue;
      suppressedByCollapse.add(curId);
      const kids = childrenByParent.get(curId) || [];
      for (const kId of kids) {
        if (!visited.has(kId) && !suppressedByCollapse.has(kId)) q.push(kId);
      }
      const curM = cleanMembers[curId];
      if (curM) {
        const spList = getAllSpousesOf(curM);
        for (const sp of spList) {
          if (visited.has(sp.id) || suppressedByCollapse.has(sp.id)) continue;
          if (hasParentsInTree(sp)) continue;
          const spPartners = getAllSpousesOf(sp);
          const hasVisitedPartner = spPartners.some((p) => visited.has(p.id));
          if (!hasVisitedPartner) {
            suppressedByCollapse.add(sp.id);
          }
        }
      }
    }
  };

  // Detect whether a small auxiliary/in-law root only bridges into unvisited (collapsed) main-tree branches
  const isAuxiliaryRootOnlyForCollapsedBranch = (rootMember: FamilyMember): boolean => {
    if (collapsedParentIds.size === 0 || primaryRootMaxHeight <= 2) return false;
    const stat = getRootDownStats(rootMember.id);
    if (stat.maxHeight >= primaryRootMaxHeight * 0.5) return false;

    const descSeen = new Set<string>([rootMember.id]);
    const dq: string[] = [rootMember.id];
    let hasMainTreeLink = false;
    let hasAnyVisitedLink = false;

    for (let di = 0; di < dq.length && di < 500; di++) {
      const cid = dq[di];
      const cm = cleanMembers[cid];
      if (!cm) continue;
      if (visited.has(cid)) {
        hasAnyVisitedLink = true;
      }

      const partners = new Set<string>();
      getSpousesOf(cm).forEach((s) => partners.add(s.id));
      const kids = childrenByParent.get(cid) || [];
      for (const kId of kids) {
        if (!descSeen.has(kId)) {
          descSeen.add(kId);
          dq.push(kId);
        }
        const kid = cleanMembers[kId];
        if (kid?.fatherId && kid.fatherId !== cid) partners.add(kid.fatherId);
        if (kid?.motherId && kid.motherId !== cid) partners.add(kid.motherId);
      }

      for (const pid of partners) {
        if (visited.has(pid)) {
          hasAnyVisitedLink = true;
        } else if (hasParentsInTree(cleanMembers[pid])) {
          hasMainTreeLink = true;
        }
      }
    }

    return hasMainTreeLink && !hasAnyVisitedLink;
  };

  sortedRoots.forEach((root, idx) => {
    if (isAuxiliaryRootOnlyForCollapsedBranch(root)) {
      markSuppressedFrom([root.id]);
      return;
    }
    if (idx > 0 && visited.size > 0) {
      if (orientation === 'horizontal') {
        currentY += FAMILY_SPACING_Y + 100;
      } else {
        currentX += FAMILY_SPACING + 100;
      }
    }
    const startDepth = computeAlignedRootDepth(root);
    layoutFamilyBranch(root.id, startDepth);
  });

  if (collapsedSubtreeRootChildIds.length > 0) {
    markSuppressedFrom(collapsedSubtreeRootChildIds);
  }

  // Ensure any orphaned or disconnected member is guaranteed to be laid out at an inferred depth
  // (preferring the depth of any already-placed spouse, child, or parent before defaulting to 0)
  const inferDepthFromPlacedNodes = (m: FamilyMember): number | null => {
    const mSpouseIds = m.spouseIds && m.spouseIds.length > 0 ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
    for (const spId of mSpouseIds) {
      const placedSp = nodes.find((n) => n.id === spId || n.member?.id === spId);
      if (placedSp && placedSp.depth !== undefined) return placedSp.depth;
    }
    for (const c of Object.values(cleanMembers)) {
      if (c.fatherId === m.id || c.motherId === m.id) {
        const placedChild = nodes.find((n) => n.id === c.id || n.member?.id === c.id);
        if (placedChild && placedChild.depth !== undefined) return Math.max(0, placedChild.depth - 1);
      }
    }
    if (m.fatherId) {
      const placedFather = nodes.find((n) => n.id === m.fatherId || n.member?.id === m.fatherId);
      if (placedFather && placedFather.depth !== undefined) return placedFather.depth + 1;
    }
    if (m.motherId) {
      const placedMother = nodes.find((n) => n.id === m.motherId || n.member?.id === m.motherId);
      if (placedMother && placedMother.depth !== undefined) return placedMother.depth + 1;
    }
    return null;
  };

  const isOmittedDivorcedExternalSpouse = (m: FamilyMember): boolean => {
    if (hasParentsInTree(m)) return false;
    if (getSpousesOf(m).length > 0) return false;
    const hasDivorcedLink = Object.values(cleanMembers).some((other) => isDivorcedPair(m, other));
    if (!hasDivorcedLink) return false;
    const myKids = childrenByParent.get(m.id) || [];
    const hasUnplacedChild = myKids.some((kId) => !visited.has(kId) && !suppressedByCollapse.has(kId));
    return !hasUnplacedChild;
  };

  let orphanGuard = 0;
  const allCleanValues = Object.values(cleanMembers);
  while (orphanGuard < allCleanValues.length + 5) {
    orphanGuard++;
    const unvisitedList = allCleanValues.filter(
      (m) => !visited.has(m.id) && !suppressedByCollapse.has(m.id) && !isOmittedDivorcedExternalSpouse(m)
    );
    if (unvisitedList.length === 0) break;

    let nextTarget: FamilyMember | undefined;
    let nextDepth = 0;

    for (const cand of unvisitedList) {
      const inferred = inferDepthFromPlacedNodes(cand);
      if (inferred !== null) {
        nextTarget = cand;
        nextDepth = inferred;
        break;
      }
    }
    if (!nextTarget) {
      nextTarget = unvisitedList[0];
      nextDepth = 0;
    }

    if (orientation === 'horizontal') {
      currentY += FAMILY_SPACING_Y + 100;
    } else {
      currentX += FAMILY_SPACING + 100;
    }
    layoutFamilyBranch(nextTarget.id, nextDepth);
  }

  // Compact Y or X positions for visible nodes to remove large gaps caused by hidden generations
  const visibleNodesList = nodes.filter((n) => !hiddenMemberIds.has(n.id));
  const uniqueDepths = Array.from(new Set(visibleNodesList.map((n) => n.depth ?? 0))).sort((a, b) => a - b);

  if (uniqueDepths.length > 0) {
    const compactDepthMap: Record<number, number> = {};
    uniqueDepths.forEach((d, idx) => {
      compactDepthMap[d] = idx;
    });

    const maxCompactDepth = uniqueDepths.length > 0 ? uniqueDepths.length - 1 : 0;

    nodes.forEach((node) => {
      const rawDepth = node.depth ?? 0;
      const compactDepth = compactDepthMap[rawDepth] !== undefined ? compactDepthMap[rawDepth] : rawDepth;
      if (orientation === 'horizontal') {
        // RTL Horizontal layout: Ancestors (depth 0) placed on the RIGHT, descendants branch towards the LEFT
        node.x = (maxCompactDepth - compactDepth) * LEVEL_WIDTH + 50;
      } else {
        node.y = compactDepth * LEVEL_HEIGHT + 50;
      }
    });

    const nodeByExactIdCompact = new Map(nodes.map((n) => [n.id, n]));

    // Update connection lines according to updated RTL node positions
    lines.forEach((line) => {
      if (line.type === 'marriage') {
        const m1Id = line.m1Id;
        const m2Id = line.m2Id;
        if (!m1Id || !m2Id) return;
        const m1Node = nodeByExactIdCompact.get(m1Id);
        // Match exact node ID first, then local proxy node for partner
        const m2Node =
          nodeByExactIdCompact.get(m2Id) ||
          nodes.find((n) => n.id === `spouse_${m1Id}_${m2Id}`) ||
          nodes.find((n) => n.isSpouseNode && n.partnerId === m1Id && (n.member?.id === m2Id || n.id.endsWith(`_${m2Id}`)));

        if (m1Node && m2Node) {
          const spousePath = calculateSpouseSVGPath({
            node1: m1Node,
            node2: m2Node,
            orientation,
            archOffset: line.archOffset,
          });
          line.x1 = spousePath.startX;
          line.y1 = spousePath.startY;
          line.x2 = spousePath.endX;
          line.y2 = spousePath.endY;
          line.heartX = spousePath.heartX;
          line.heartY = spousePath.heartY;
          line.pathData = spousePath.pathD;
          line.casingPathData = spousePath.casingPathD;
          if (line.isDivorced === undefined) {
            line.isDivorced = Boolean(
              (m1Node.member?.divorcedSpouseIds && m1Node.member.divorcedSpouseIds.includes(m2Node.member?.id || '')) ||
              (m2Node.member?.divorcedSpouseIds && m2Node.member.divorcedSpouseIds.includes(m1Node.member?.id || ''))
            );
          }
        }
      } else if (orientation === 'horizontal') {
        const resolveHorizontalParentNode = (pId: string): PositionedNode | undefined => {
          const direct = nodes.find((n) => n.id === pId);
          if (direct) return direct;
          const rel = coupleRelations.find((r) => r.id === pId);
          if (rel) return nodes.find((n) => n.id === rel.m1Id) || nodes.find((n) => n.member?.id === rel.m1Id);
          return undefined;
        };
        if (line.type === 'child-drop') {
          const parentId = line.parentId;
          if (!parentId) return;
          const pNode = resolveHorizontalParentNode(parentId);
          if (pNode) {
            const dropX1 = pNode.x;
            const dropX2 = pNode.x - (LEVEL_WIDTH - CARD_WIDTH) / 2;
            line.x1 = dropX1;
            line.x2 = dropX2;
          }
        } else if (line.type === 'parent-bridge') {
          const parentId = line.parentId;
          if (!parentId) return;
          const pNode = resolveHorizontalParentNode(parentId);
          if (pNode) {
            const dropX2 = pNode.x - (LEVEL_WIDTH - CARD_WIDTH) / 2;
            line.x1 = dropX2;
            line.x2 = dropX2;
          }
        } else if (line.type === 'child-connect') {
          const childId = line.childId;
          if (!childId) return;
          const cNode = nodes.find((n) => n.id === childId);
          if (cNode) {
            const childRightEdge = cNode.x + CARD_WIDTH;
            const dropX2 = cNode.x + LEVEL_WIDTH - (LEVEL_WIDTH - CARD_WIDTH) / 2;
            line.x1 = dropX2;
            line.x2 = childRightEdge;
          }
        }
      }
    });
  }

  // 2. Build maps and execute dynamic recursive sibling spacing to prevent any subtree overlaps
  const childrenMap = branchChildrenMap;
  const nodesMap = new Map<string, PositionedNode>();
  // Primary nodes first
  nodes.forEach((n) => {
    nodesMap.set(n.id, n);
    if (!n.isSpouseNode && n.member?.id) {
      nodesMap.set(n.member.id, n);
    }
  });
  // Spouse nodes only if member.id is not already mapped to primary node
  nodes.forEach((n) => {
    if (n.isSpouseNode && n.member?.id && !nodesMap.has(n.member.id)) {
      nodesMap.set(n.member.id, n);
    }
  });

  // Sort children by visual position
  childrenMap.forEach((cList) => {
    cList.sort((a, b) => {
      const nodeA = nodesMap.get(a);
      const nodeB = nodesMap.get(b);
      if (nodeA && nodeB) {
        return orientation === 'vertical' ? nodeA.x - nodeB.x : nodeA.y - nodeB.y;
      }
      return 0;
    });
  });

  // Run recursive subtree spacing across all root branches and any disconnected/co-union branches
  const spacingVisited = new Set<string>();
  const spacingGap =
    orientation === 'vertical'
      ? Math.max(18, Math.round(FAMILY_SPACING * 0.8))
      : Math.max(16, Math.round(FAMILY_SPACING_Y * 0.64));
  roots.forEach((root) => {
    adjustSiblingSubtreeSpacingRecursive(
      root.id,
      childrenMap,
      nodesMap,
      orientation,
      spacingGap,
      spacingVisited,
      externalCoUnionsMap,
      clusterExtraNodesMap
    );
  });
  childrenMap.forEach((_, parentId) => {
    if (!spacingVisited.has(parentId)) {
      adjustSiblingSubtreeSpacingRecursive(
        parentId,
        childrenMap,
        nodesMap,
        orientation,
        spacingGap,
        spacingVisited,
        externalCoUnionsMap,
        clusterExtraNodesMap
      );
    }
  });

  // Detect and resolve node collisions, overlapping lines, and sanitize cross-tree lines
  const collisionMinGap =
    orientation === 'vertical'
      ? Math.max(14, Math.round(FAMILY_SPACING * 0.58))
      : Math.max(12, Math.round(FAMILY_SPACING_Y * 0.48));
  const collisionResult = detectAndResolveCollisions(
    nodes,
    lines,
    coupleRelations,
    orientation,
    collisionMinGap
  );

  const rawNodes = collisionResult.nodes;
  const rawLines = collisionResult.lines;
  const rawCoupleRelations = collisionResult.coupleRelations;

  // Guarantee strictly unique IDs for all lines to prevent any React duplicate key warnings
  const seenLineIds = new Set<string>();
  const finalLines: SVGLine[] = [];
  rawLines.forEach((l, idx) => {
    let lineId = l.id || `line_${idx}`;
    if (seenLineIds.has(lineId)) {
      lineId = `${lineId}_${idx}`;
    }
    seenLineIds.add(lineId);
    finalLines.push({ ...l, id: lineId });
  });

  // Guarantee strictly unique IDs for all nodes
  const seenNodeIds = new Set<string>();
  const finalNodes: PositionedNode[] = [];
  rawNodes.forEach((n, idx) => {
    let nodeId = n.id || `node_${idx}`;
    if (seenNodeIds.has(nodeId)) {
      nodeId = `${nodeId}_${idx}`;
    }
    seenNodeIds.add(nodeId);
    finalNodes.push({ ...n, id: nodeId });
  });

  // Guarantee strictly unique IDs for couple relations
  const seenRelIds = new Set<string>();
  const finalCoupleRelations: CoupleRelation[] = [];
  rawCoupleRelations.forEach((r, idx) => {
    let relId = r.id || `rel_${idx}`;
    if (seenRelIds.has(relId)) {
      relId = `${relId}_${idx}`;
    }
    seenRelIds.add(relId);
    finalCoupleRelations.push({ ...r, id: relId });
  });

  // Calculate overall bounds
  if (finalNodes.length > 0) {
    minX = Math.min(...finalNodes.map((n) => n.x)) - 100;
    maxX = Math.max(...finalNodes.map((n) => n.x + n.width)) + 100;
    minY = Math.min(...finalNodes.map((n) => n.y)) - 50;
    maxY = Math.max(...finalNodes.map((n) => n.y + n.height)) + 150;
  }

  return {
    nodes: finalNodes,
    lines: finalLines,
    coupleRelations: finalCoupleRelations,
    bounds: { minX, maxX, minY, maxY }
  };
}

// Generate an initials avatar SVG/color based on gender
export function getAvatarConfig(firstName?: string | null, lastName?: string | null, gender?: 'male' | 'female' | 'other' | string) {
  const f = typeof firstName === 'string' ? firstName.trim() : '';
  const l = typeof lastName === 'string' ? lastName.trim() : '';
  const initials = `${f ? f[0] : ''} ${l ? l[0] : ''}`.trim();
  let bgGradient = 'from-[#939A77] to-[#7D8461] text-white border-[#6B7152]';
  let hoverBg = 'hover:border-[#6B7152]';
  
  if (gender === 'female') {
    bgGradient = 'from-[#EBD9CE] to-[#D5B5A1] text-[#4A3728] border-[#C3A18C]';
    hoverBg = 'hover:border-[#C3A18C]';
  } else if (gender === 'other') {
    bgGradient = 'from-[#F5F1EB] to-[#DED4C8] text-[#4A3728] border-[#C5BCAE]';
    hoverBg = 'hover:border-[#C5BCAE]';
  }

  return { initials, bgGradient, hoverBg };
}

/**
 * Searches and identifies Rashid Seddiqi (son of Ibrahim, son of Abdul Khaliq, son of Abdul Rahman)
 * as the primary focal member upon site opening.
 */
export function findRashidSeddiqiFocalMember(members: Record<string, FamilyMember>): string | null {
  const allMembers = Object.values(members || {});
  if (allMembers.length === 0) return null;

  const normalizeStr = (str: string | undefined | null) => {
    return (str || '')
      .trim()
      .toLowerCase()
      .replace(/[ي]/g, 'ی')
      .replace(/[ك]/g, 'ک')
      .replace(/[آأإ]/g, 'ا')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, '');
  };

  let bestCandidate: FamilyMember | null = null;
  let bestScore = -1;

  for (const m of allMembers) {
    if (!m || typeof m !== 'object') continue;
    const fn = normalizeStr(m.firstName);
    const ln = normalizeStr(m.lastName);
    const fullName = `${fn}${ln}`;
    const bio = normalizeStr(m.bio);

    // Check if member is Rashid or has ID m_rashed
    const isRashid = fn.includes('راشد') || m.id === 'm_rashed' || fullName.includes('راشد');
    if (!isRashid) continue;

    let score = 500;
    if (m.id === 'm_rashed') score += 200;
    if (ln.includes('صدیقی')) score += 100;

    // Check lineage: Father (ابراهیم) -> Grandfather (عبدالخالق) -> Great-Grandfather (عبدالرحمن)
    const father = m.fatherId ? members[m.fatherId] : null;
    if (father) {
      const fatherFn = normalizeStr(father.firstName);
      const isIbrahim = fatherFn.includes('ابراهیم') || fatherFn.includes('ابرهیم') || father.id === 'm_ebrahim';
      if (isIbrahim) {
        score += 300;

        const gf = father.fatherId ? members[father.fatherId] : null;
        if (gf) {
          const gfFn = normalizeStr(gf.firstName);
          const isKhaliq = gfFn.includes('عبدالخالق') || gfFn.includes('عبدخالق') || gf.id === 'm_abdalkhaleq';
          if (isKhaliq) {
            score += 300;

            const ggf = gf.fatherId ? members[gf.fatherId] : null;
            if (ggf) {
              const ggfFn = normalizeStr(ggf.firstName);
              const isRahman = ggfFn.includes('عبدالرحمن') || ggfFn.includes('عبدالرحمان') || ggfFn.includes('عبدرحمان') || ggf.id === 'm_abdalrahman';
              if (isRahman) {
                score += 400; // Perfect match: Rashid son of Ibrahim son of Abdul Khaliq son of Abdul Rahman
              }
            }
          }
        }
      }
    } else {
      // Check bio mentions
      if (bio.includes('ابراهیم')) score += 150;
      if (bio.includes('عبدالخالق')) score += 150;
      if (bio.includes('عبدالرحمن') || bio.includes('عبدالرحمان')) score += 150;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = m;
    }
  }

  return bestCandidate ? bestCandidate.id : null;
}

/**
 * Resolves the default focal member ID with highest priority given to Rashid Seddiqi,
 * followed by configured focal roots or explicit roots.
 */
export function resolveDefaultFocalMemberId(
  members: Record<string, FamilyMember>,
  customFocalId?: string | null,
  selectedMemberId?: string | null
): string | null {
  if (!members || Object.keys(members).length === 0) return null;

  // 1. Highest Priority: Rashid Seddiqi (son of Ibrahim, son of Abdul Khaliq, son of Abdul Rahman)
  const rashidId = findRashidSeddiqiFocalMember(members);
  if (rashidId && members[rashidId]) {
    return rashidId;
  }

  // 2. Explicit custom focal ID if set
  if (customFocalId && members[customFocalId]) {
    return customFocalId;
  }

  // 3. Selected member if valid
  if (selectedMemberId && members[selectedMemberId]) {
    return selectedMemberId;
  }

  // 4. Explicit root property in database
  const explicitRoot = Object.values(members).find((m) => m && (m.isRoot === true || m.isFocalRoot === true));
  if (explicitRoot) {
    return explicitRoot.id;
  }

  // 5. Fallback well-known IDs
  if (members['m_rashed']) return 'm_rashed';
  if (members['m_ebrahim']) return 'm_ebrahim';
  if (members['m_najmuddin']) return 'm_najmuddin';
  if (members['m_saad']) return 'm_saad';
  if (members['m_abdullah']) return 'm_abdullah';

  const validMembers = Object.values(members).filter((m): m is FamilyMember => Boolean(m && m.id));
  return validMembers.length > 0 ? validMembers[0].id : null;
}

function parseSingleCalendarDateToGregorianInt(
  rawStr: string | undefined | null,
  calType: CalendarType = 'shamsi'
): number | null {
  if (!rawStr) return null;
  const clean = toEnglishDigits(rawStr).trim();
  if (!clean) return null;

  // Handle negative pre-Hijra dates such as "-35", "-51", "-22/07/20"
  const negMatch = clean.match(/^-\s*(\d{1,4})(?:[/.-\s]+(\d{1,2})(?:[/.-\s]+(\d{1,2}))?)?/);
  if (negMatch) {
    const negYear = -parseInt(negMatch[1], 10);
    const m = negMatch[2] ? Math.max(1, Math.min(12, parseInt(negMatch[2], 10))) : 1;
    const d = negMatch[3] ? Math.max(1, Math.min(31, parseInt(negMatch[3], 10))) : 1;
    const gy = negYear + 622;
    return gy * 10000 + m * 100 + d;
  }

  let y: number | null = null;
  let m = 1;
  let d = 1;

  // 1) YYYY/MM/DD or YYYY-MM-DD or YYYY.MM.DD
  const matchYMD = clean.match(/(\d{3,4})\s*[/.-\s]\s*(\d{1,2})\s*[/.-\s]\s*(\d{1,2})/);
  if (matchYMD) {
    y = parseInt(matchYMD[1], 10);
    m = Math.max(1, Math.min(12, parseInt(matchYMD[2], 10)));
    d = Math.max(1, Math.min(31, parseInt(matchYMD[3], 10)));
  } else {
    // 2) DD/MM/YYYY
    const matchDMY = clean.match(/(\d{1,2})\s*[/.-\s]\s*(\d{1,2})\s*[/.-\s]\s*(\d{3,4})/);
    if (matchDMY) {
      d = Math.max(1, Math.min(31, parseInt(matchDMY[1], 10)));
      m = Math.max(1, Math.min(12, parseInt(matchDMY[2], 10)));
      y = parseInt(matchDMY[3], 10);
    } else {
      // 3) YYYY/MM
      const matchYM = clean.match(/(\d{3,4})\s*[/.-\s]\s*(\d{1,2})/);
      if (matchYM) {
        y = parseInt(matchYM[1], 10);
        m = Math.max(1, Math.min(12, parseInt(matchYM[2], 10)));
      } else {
        // 4) 3- or 4-digit year anywhere (e.g. "1350", "1971", "586")
        const matchYear = clean.match(/(\d{3,4})/);
        if (matchYear) {
          y = parseInt(matchYear[1], 10);
        } else {
          // 5) 2-digit shorthand (e.g. "55" -> 1355)
          const match2 = clean.match(/^(\d{2})$/);
          if (match2) {
            const shortY = parseInt(match2[1], 10);
            y = shortY > 20 ? 1300 + shortY : 1400 + shortY;
          }
        }
      }
    }
  }

  if (y === null || !Number.isFinite(y) || y <= 0) return null;

  // Auto-detect Gregorian years >= 1650 even if stored under shamsi/default calendar
  const effectiveCal: CalendarType = y >= 1650 ? 'gregorian' : calType;

  if (effectiveCal === 'gregorian') {
    return y * 10000 + m * 100 + d;
  }
  if (effectiveCal === 'qamari') {
    const g = hijriToGregorian(y, m, d);
    return g.gy * 10000 + g.gm * 100 + g.gd;
  }
  const g = jalaliToGregorian(y, m, d);
  return g.gy * 10000 + g.gm * 100 + g.gd;
}

/**
 * Parses a birthDate string or FamilyMember (Shamsi/Qamari/Gregorian, year, or full date)
 * into a unified chronological Gregorian YYYYMMDD number for accurate cross-calendar sorting.
 * Smaller number = Born earlier = Older person (بزرگتر).
 * Larger number = Born later = Younger person (کوچکتر).
 */
export function parseBirthDateToComparableValue(
  dateInput?: string | null | FamilyMember
): number | null {
  if (!dateInput) return null;

  if (typeof dateInput === 'object') {
    if (dateInput.birthDateGregorian) {
      const val = parseSingleCalendarDateToGregorianInt(dateInput.birthDateGregorian, 'gregorian');
      if (val !== null) return val;
    }
    if (dateInput.birthDateShamsi) {
      const val = parseSingleCalendarDateToGregorianInt(dateInput.birthDateShamsi, 'shamsi');
      if (val !== null) return val;
    }
    if (dateInput.birthDateQamari) {
      const val = parseSingleCalendarDateToGregorianInt(dateInput.birthDateQamari, 'qamari');
      if (val !== null) return val;
    }
    if (dateInput.birthDate) {
      return parseSingleCalendarDateToGregorianInt(
        dateInput.birthDate,
        dateInput.birthCalendarType || 'shamsi'
      );
    }
    return null;
  }

  return parseSingleCalendarDateToGregorianInt(dateInput, 'shamsi');
}

/**
 * Sorts children of a person by age:
 * - Vertical orientation: From right to left (Oldest on the Right, Youngest on the Left).
 *   Since array elements are rendered at increasing X (from left to right),
 *   the leftmost element (index 0, smallest X) is the youngest (highest birth year value),
 *   and the rightmost element (last index, largest X) is the oldest (lowest birth year value).
 *   When viewing the screen from right to left, the oldest is on the far right.
 * - Horizontal orientation: From top to bottom (Oldest on top, Youngest at bottom).
 */
export function sortChildrenByAgeRTL(
  childrenList: FamilyMember[],
  orientation: 'vertical' | 'horizontal' = 'vertical'
): FamilyMember[] {
  if (childrenList.length <= 1) return childrenList;

  return [...childrenList].sort((a, b) => {
    const valA = parseBirthDateToComparableValue(a);
    const valB = parseBirthDateToComparableValue(b);

    // If both have known birth dates
    if (valA !== null && valB !== null) {
      if (orientation === 'vertical') {
        // Vertical layout: rendered from left to right (increasing X).
        // To have Oldest on the Right and Youngest on the Left:
        // Left (index 0) = Youngest (higher birth value)
        // Right (index N-1) = Oldest (lower birth value)
        return valB - valA;
      } else {
        // Horizontal layout: rendered from top to bottom (increasing Y).
        // Top (index 0) = Oldest (lower birth value)
        // Bottom (index N-1) = Youngest (higher birth value)
        return valA - valB;
      }
    }

    // Known age vs unknown age
    if (valA !== null && valB === null) {
      return orientation === 'vertical' ? 1 : -1;
    }
    if (valA === null && valB !== null) {
      return orientation === 'vertical' ? -1 : 1;
    }

    return 0;
  });
}

