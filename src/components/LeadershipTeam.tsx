"use client";

import React, { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowUpRight, Briefcase, CalendarDays, Crown, X } from "lucide-react";
import type { TeamMember } from "@/lib/team";

function initials(name: string) {
  return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

function Avatar({ member, className }: { member: TeamMember; className: string }) {
  if (member.photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- admin uploads are served from an API route; next/image adds nothing here
      <img
        src={member.photo}
        alt={`${member.name}, ${member.designation}`}
        loading="lazy" /* ninth section, far below the fold: never the LCP */
        decoding="async"
        className={`${className} bg-paper-3 object-cover object-[50%_25%]`}
      />
    );
  }
  // No real photo yet: initials, never a stand-in face.
  return (
    <div role="img" aria-label={member.name} className={`${className} flex items-center justify-center bg-accent-subtle font-display font-semibold text-accent`}>
      {initials(member.name)}
    </div>
  );
}

function Facts({ member, className = "" }: { member: TeamMember; className?: string }) {
  if (member.age == null && !member.experience) return null;
  return (
    <dl className={`flex flex-wrap gap-x-6 gap-y-2 text-sm ${className}`}>
      {member.age != null && (
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-accent" aria-hidden />
          <dt className="text-ink-2">Age</dt>
          <dd className="font-medium text-ink num">{member.age} years</dd>
        </div>
      )}
      {member.experience && (
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-accent" aria-hidden />
          <dt className="text-ink-2">Experience</dt>
          <dd className="font-medium text-ink">{member.experience}</dd>
        </div>
      )}
    </dl>
  );
}

function FounderBadge() {
  return (
    <span className="badge badge-brand">
      <Crown className="h-3.5 w-3.5" aria-hidden />
      Founder
    </span>
  );
}

// The whole card is clickable via the name button's ::after overlay: valid markup, one tab stop per card.
const stretchedButton = "text-left focus:outline-none after:absolute after:inset-0 after:rounded-card after:content-['']";

const cardMotion =
  "transition-[border-color,transform,box-shadow] duration-[var(--dur-standard)] ease-[var(--ease-standard)] hover:-translate-y-0.5 hover:border-rule-strong hover:shadow-pop has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus";

function ViewProfileHint() {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-accent">
      View profile
      <ArrowUpRight className="h-4 w-4 transition-transform duration-[var(--dur-hover)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
    </span>
  );
}

export default function LeadershipTeam({ members }: { members: TeamMember[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Kept after close so the content stays visible during the exit animation.
  const [selected, setSelected] = useState<TeamMember | null>(null);
  const [founder, ...coFounders] = members;
  if (!founder) return null;

  const openProfile = (member: TeamMember) => {
    flushSync(() => setSelected(member));
    dialogRef.current?.showModal();
  };
  const closeProfile = () => dialogRef.current?.close();

  return (
    <section id="leadership" className="section border-t border-rule">
      <div className="container-x">
        <div className="max-w-[60ch]">
          <h2 className="reveal text-section text-ink">Meet our leadership team</h2>
          <p className="reveal mt-5 text-lead text-ink-2" style={{ "--i": 1 } as React.CSSProperties}>
            The people behind Ads2Pub, building the future of digital advertising.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Founder: featured */}
          <article className={`reveal group card relative flex flex-col items-center p-8 text-center lg:col-span-5 ${cardMotion}`}>
            <Avatar
              member={founder}
              className="h-44 w-44 shrink-0 rounded-full text-5xl ring-4 ring-accent-subtle transition-transform duration-[var(--dur-standard)] group-hover:scale-[1.02] sm:h-48 sm:w-48"
            />
            <div className="mt-6 min-w-0">
              <FounderBadge />
              <h3 className="mt-3 text-subhead font-bold text-ink">
                <button type="button" aria-haspopup="dialog" onClick={() => openProfile(founder)} className={stretchedButton}>
                  {founder.name}
                </button>
              </h3>
              <p className="mt-1 font-medium text-accent">{founder.designation}</p>
              {founder.bio && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-ink-2">{founder.bio}</p>}
              <Facts member={founder} className="mt-4 justify-center" />
              <div className="mt-5">
                <ViewProfileHint />
              </div>
            </div>
          </article>

          {/* Co-founders */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-7">
            {coFounders.map((member, i) => (
              <article
                key={member.id}
                className={`reveal group card relative flex flex-col items-center p-8 text-center ${cardMotion}`}
                style={{ "--i": i + 1 } as React.CSSProperties}
              >
                <Avatar
                  member={member}
                  className="h-32 w-32 shrink-0 rounded-full text-3xl transition-transform duration-[var(--dur-standard)] group-hover:scale-[1.03]"
                />
                <div className="mt-5 min-w-0">
                  <h3 className="text-title font-bold text-ink">
                    <button type="button" aria-haspopup="dialog" onClick={() => openProfile(member)} className={stretchedButton}>
                      {member.name}
                    </button>
                  </h3>
                  <p className="mt-0.5 text-sm font-medium text-accent">{member.designation}</p>
                  <Facts member={member} className="mt-3 justify-center" />
                  <div className="mt-3">
                    <ViewProfileHint />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>

      {/* Profile modal: native <dialog> handles focus trapping and Esc */}
      <dialog
        ref={dialogRef}
        aria-labelledby="leader-dialog-name"
        onClick={(e) => e.target === e.currentTarget && closeProfile()}
        className="team-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-card border border-rule bg-paper p-0 text-ink shadow-pop"
      >
        {selected && (
          <div className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="relative h-28 bg-charcoal sm:h-32">
              <button
                type="button"
                onClick={closeProfile}
                aria-label="Close profile"
                className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-btn text-on-dark transition-colors hover:bg-charcoal-2 focus-visible:outline-accent-soft"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 pb-8 sm:px-8">
              <Avatar member={selected} className="relative -mt-16 h-36 w-36 rounded-full text-5xl ring-4 ring-paper sm:-mt-20 sm:h-44 sm:w-44" />
              {selected.id === founder.id && (
                <div className="mt-5">
                  <FounderBadge />
                </div>
              )}
              <h3 id="leader-dialog-name" className="mt-3 text-subhead font-bold text-ink">
                {selected.name}
              </h3>
              <p className="mt-1 font-medium text-accent">{selected.designation}</p>

              {(selected.age != null || selected.experience) && (
                <dl className="mt-6 grid grid-cols-2 gap-6 border-y border-rule py-4">
                  {selected.age != null && (
                    <div>
                      <dt className="flex items-center gap-1.5 text-sm text-ink-2">
                        <CalendarDays className="h-4 w-4" aria-hidden /> Age
                      </dt>
                      <dd className="mt-1 font-display text-title font-semibold text-ink num">{selected.age} years</dd>
                    </div>
                  )}
                  {selected.experience && (
                    <div>
                      <dt className="flex items-center gap-1.5 text-sm text-ink-2">
                        <Briefcase className="h-4 w-4" aria-hidden /> Experience
                      </dt>
                      <dd className="mt-1 font-display text-title font-semibold text-ink">{selected.experience}</dd>
                    </div>
                  )}
                </dl>
              )}

              {selected.bio && (
                <div className="mt-6">
                  <h4 className="text-sm font-semibold text-ink">About</h4>
                  <p className="mt-2 whitespace-pre-line leading-relaxed text-ink-2">{selected.bio}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
