"use client";

import { UserRound } from "lucide-react";
import React, { useCallback, useState } from "react";

import { PredictiveSearch, type Suggestion } from "@/components/common/PredictiveSearch";
import { ApiError, get } from "@/lib/api";
import type { LinkedCandidate, LinkedCandidates } from "@/lib/types/joining";

/**
 * Find a candidate in AnytimeHire by Candidate ID (CAND-00042), name or email.
 * Picking one hands it to `onPick`; the box then shows its Candidate ID.
 */
export function LinkedCandidateSearch({
  id,
  onPick,
  placeholder = "CAND-00042, a name or an email",
  invalid,
}: {
  id: string;
  onPick: (candidate: LinkedCandidate) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  const [term, setTerm] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const find = useCallback(
    async (query: string): Promise<Suggestion[]> => {
      let found: LinkedCandidates;
      try {
        found = await get<LinkedCandidates>(`/onboarding/linked-candidates?q=${encodeURIComponent(query)}`);
      } catch (caught) {
        setProblem(caught instanceof ApiError ? caught.detail : "AnytimeHire could not be reached.");
        return [];
      }
      setProblem(found.error ?? null);
      setNotice(found.notice ?? null);
      return found.candidates.map((candidate, index) => ({
        id: `cand:${index}:${candidate.ref || candidate.email || candidate.name}`,
        label: [candidate.candidate_id, candidate.name].filter(Boolean).join(" · "),
        description: [
          candidate.job,
          candidate.email,
          candidate.in_directory ? "Already in the directory" : null,
        ]
          .filter(Boolean)
          .join(" · "),
        hint: candidate.status ?? undefined,
        icon: UserRound,
        onSelect: () => {
          setTerm(candidate.candidate_id ?? candidate.name);
          onPick(candidate);
        },
      }));
    },
    [onPick],
  );

  return (
    <div className="grid min-w-0 gap-1">
      <PredictiveSearch
        wrapperClassName="w-full min-w-0"
        id={id}
        value={term}
        onValueChange={setTerm}
        loadSuggestions={find}
        minChars={2}
        maxLength={100}
        placeholder={placeholder}
        emptyText={notice ? `No candidate matches. ${notice}` : "No candidate in AnytimeHire matches."}
        aria-invalid={invalid}
        aria-label="Search AnytimeHire candidates"
        listClassName="w-[max(var(--radix-popover-trigger-width),22rem)]"
      />
      {problem && <p className="text-xs text-destructive">{problem}</p>}
      {!problem && notice && <p className="text-xs text-muted-foreground">{notice}</p>}
    </div>
  );
}
