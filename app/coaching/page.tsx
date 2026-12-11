import Image from "next/image";
import { existsSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import DmvPageHeader from "@/components/dmv-page-header";

export const metadata = {title: "Coaches", description: "Meet the DMV Attack coaching staff for quarterback, receiver, defensive back, line and performance development."};

type Coach = {
  number: string;
  name: string;
  title: string;
  school: string;
  photo?: string;
  roleLabel?: string;
  eagerPhoto?: boolean;
  instagram?: string;
  url?: string;
  bio: string;
  playing: string[];
  development: string[];
  program?: string;
};

const staff: Coach[] = [
  {
    number: "01",
    name: "Tae Crews-Naylor",

    title:
      "Co-Founder | QB Development | Offensive Development",

    school:
      "QB Coach • Stone Bridge High School • Ashburn, Virginia",

    photo:
      "/CoachTae.jpeg",

    instagram:
      "@coachtae3",

    url:
      "https://www.instagram.com/coachtae3/",

    bio:
      "Former college quarterback and experienced quarterback coach focused on offensive development, quarterback mechanics, football IQ and preparing athletes for the next level. In 2026, Stone Bridge finished 11–2, went 6–0 in the Potomac District, won its region championship and reached the VHSL Class 5 state semifinals.",

    playing: [
      "Loudoun County High School",
      "Fairmont State University • Quarterback",
      "2019 NCAA Passing Efficiency Leader • 178.3",
      "5,683 Career Passing Yards",
      "55 Total Touchdowns",
      "Loudoun County High School Hall of Fame",
    ],

    development: [
      "Stone Bridge High School • QB Coach • 2026: 11–2 overall, 6–0 Potomac District, Region D champion, Class 5 state semifinalist",
      "Coach Tae QB Development",
      "DMV Attack Co-Founder",
      "Quarterback + Offensive Development",
    ],
  },

  {
    number: "02",
    name: "Dante Absher",

    title:
      "Co-Founder | WR Development | Speed & Performance",

    school:
      "Coach • Independence High School • Brambleton, Virginia",

    photo:
      "/CoachDante.jpeg",

    instagram:
      "@dasp_training",

    url:
      "https://www.instagram.com/dasp_training/",

    bio:
      "Former collegiate and professional wide receiver bringing position development, speed development, agility and athletic performance training, competition and mentorship to DMV Attack athletes. Independence finished 5–6 in 2026, went 3–3 in Cedar Run District play and qualified for the Class 6 region playoffs.",

    playing: [
      "Park View High School",
      "Park View High School Hall of Fame",
      "Glenville State University • Wide Receiver",
      "First Team All-MEC",
      "214 Career Receptions",
      "2,669 Career Receiving Yards",
      "Montreal Alouettes • CFL",
      "Arizona Cardinals • Rookie Minicamp Invite",
    ],

    development: [
      "Independence High School • Coach • 2026: 5–6 overall, 3–3 Cedar Run District; Class 6 region playoff qualifier",
      "DASP Training",
      "DMV Attack Co-Founder",
      "Next Up NOVA",
      "Wide Receiver Development",
      "Speed + Agility + Performance",
    ],
  },

  {
    number: "03",
    name: "Ross Madison",

    title:
      "Co-Founder | Defensive Backs | Speed & Performance",

    school:
      "Coach • Loudoun Valley High School • Purcellville, Virginia",

    photo:
      "/CoachRoss.jpeg",

    instagram:
      "@r.a.m_training",

    url:
      "https://www.instagram.com/r.a.m_training/",

    bio:
      "Former Division I and professional defensive back bringing high-level football experience, speed development, agility and athletic performance training to DMV Attack. Loudoun Valley finished 9–2 in 2026, won the Dulles District at 4–0 and advanced to the region playoffs.",

    playing: [
      "Heritage High School",
      "Heritage High School Hall of Fame",
      "Hargrave Military Academy",
      "University of Toledo • Safety • #21",
      "Washington • 2014",
      "Denver • 2015",
    ],

    development: [
      "Loudoun Valley High School • Coach • Purcellville, Virginia • 2026: 9–2 overall, 4–0 Dulles District",
      "RAM Training",
      "DMV Attack Co-Founder",
      "Defensive Back Development",
      "Speed + Agility + Performance",
    ],
  },
  {
    number: "04",
    name: "Steve Turner",
    title: "Defensive Backs | Safety Development",
    roleLabel: "Defensive Backs Coach",
    eagerPhoto: true,
    school: "Defensive Coordinator • Woodbridge High School",
    photo: existsSync(join(process.cwd(), "public", "CoachSteveTurner.jpeg")) ? "/CoachSteveTurner.jpeg" : undefined,
    bio: "Stephen ‘Steve’ Turner is the defensive coordinator at Woodbridge High School. The Vikings finished the 2026 season 9–2 overall and went 6–0 in Cardinal District play. A Gwynn Park High School product from Clinton, Maryland, Turner began his Fairmont State career at linebacker before moving to safety. He wore No. 15 for the Falcons from 2015 to 2018 and played alongside DMV Attack co-founder Tae Crews-Naylor. He was a three-time First Team All-Mountain East selection from 2016 through 2018, earned First Team All-Region honors in 2016 and 2017, and was named Second Team All-Region in 2018, his senior season.",
    playing: [
      "Fairmont State University • Safety • No. 15 • 2015–2018",
      "2017 Don Hansen Honorable Mention All-America",
      "First Team All-Mountain East • 2016, 2017 and 2018",
      "First Team All-Region • 2016 and 2017",
      "Second Team All-Region • 2018 (Senior Season)",
      "Don Hansen All-Super Region 1 • Third Team in 2016, First Team in 2017",
      "2017 • 58 Tackles and 4 Interceptions",
      "Through November 1, 2018 • 10 Career Interceptions, 225 Return Yards and 2 Touchdowns",
      "MEC Defensive Player of the Week • 2017 and 2018",
    ],
    development: [
      "Woodbridge High School • Defensive Coordinator",
      "2026 Woodbridge Vikings • 9–2 Overall, 6–0 in the Cardinal District",
      "Defensive Back Development",
      "Safety Play and Coverage Fundamentals",
    ],
  },
  {
    number: "05",
    name: "Norman Wallace",
    title: "Big Man 5v5 | Offensive Line Development",
    school: "Fairmont State University • Offensive Line",
    photo: "/normanwallace.jpeg",
    bio: "Former Fairmont State offensive lineman who appeared in 10 games and made seven starts at left guard in 2016. Wallace was part of an offensive front that helped the Falcons set single-season school records for total offense, total first downs and passing first downs. That unit produced 4,690 yards of total offense, averaged nearly 30 points per game and ranked third in its conference in sacks allowed. He brings that collegiate perspective to DMV Attack’s offensive line development, helping athletes build the fundamentals and communication needed up front.",
    playing: [
      "Fairmont State University • Offensive Line",
      "2016 • 10 Games Played • 7 Starts at Left Guard",
      "2016 Offensive Unit • School-Record 4,690 Total Yards",
      "2016 Offensive Unit • School-Record 250 First Downs",
      "2016 Offensive Front • Third in Conference in Sacks Allowed (1.83 per Game)",
    ],
    development: [
      "DMV Attack Big Man 5v5 • O-Line Coach",
      "Program Location • Independence High School",
      "Stance, Footwork + Balance",
      "Hand Placement + Pass Protection",
      "Offensive Line Communication + Teamwork",
    ],
    program: "/big-man",
  },
  {
    number: "06",
    name: "Keionta Davis",
    title: "Big Man 5v5 | Defensive Line Development",
    school: "Chattanooga • New England Patriots",
    photo: "/Keiontadavis.jpeg",
    bio: "Super Bowl LIII champion and former New England Patriots defensive lineman. Davis played college football at the University of Tennessee at Chattanooga before joining the Patriots as an undrafted free agent in 2017. He appeared in NFL games during the 2018 season and was a member of New England’s Super Bowl LIII championship team. He brings experience from the college game and an NFL championship organization to DMV Attack’s Big Man 5v5 program, helping defensive linemen develop get-off, leverage, hand use and pass rush technique. His focus is on building the fundamentals, controlled movement and understanding of responsibilities athletes need at the line of scrimmage.",
    playing: [
      "University of Tennessee at Chattanooga • Defensive Line",
      "Chattanooga Mocs • NCAA Division I Football",
      "New England Patriots • NFL Defensive Line",
      "Super Bowl LIII Champion • New England Patriots",
      "Joined New England as an Undrafted Free Agent • 2017",
      "NFL Game Appearances • 2018 Season",
    ],
    development: [
      "DMV Attack Big Man 5v5 • D-Line Coach",
      "Program Location • Independence High School",
      "Get-Off + Leverage",
      "Hand Use + Pass Rush Fundamentals",
      "Controlled Movement + Defensive Line Responsibilities",
    ],
    program: "/big-man",
  },
];

export default function CoachingPage() {
  return (
    <main className="min-h-screen bg-black text-white">

      <DmvPageHeader
        eyebrow="DMV Attack Leadership"
        title="Coaching Staff"
        description="Former college and professional athletes now developing the next generation across Northern Virginia."
      />


      <section className="mx-auto max-w-7xl px-4 py-16 md:px-8">

        <div className="space-y-8">

          {staff.map((coach) => (
            <article
              key={coach.name}
              className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.025]"
            >

              <div className="grid lg:grid-cols-[360px_1fr]">


                <div className={`relative overflow-hidden ${coach.photo ? "min-h-[460px]" : "min-h-48 bg-lime-400/5"}`}>

                  {coach.photo && <Image
                    src={coach.photo}
                    alt={coach.name}
                    loading={coach.eagerPhoto ? "eager" : undefined}
                    fill
                    sizes="(min-width: 1024px) 360px, 100vw"
                    className="object-cover object-top"
                  />}

                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-transparent" />

                  <div className="absolute inset-x-0 bottom-0 p-7">

                    <div className="text-[10px] font-black uppercase tracking-[0.2em] text-lime-400">
                      {coach.roleLabel ?? (coach.program ? "Big Man 5v5 Coach" : "Co-Founder")}
                    </div>

                    <div className="mt-2 flex items-end justify-between">

                      <h2 className="text-3xl font-black uppercase">
                        {coach.name}
                      </h2>

                      <div className="text-5xl font-black text-white/20">
                        {coach.number}
                      </div>

                    </div>

                  </div>

                </div>


                <div className="p-7 md:p-10">

                  <div className="text-xs font-black uppercase tracking-[0.14em] text-lime-400">
                    {coach.title}
                  </div>

                  <div className="mt-2 text-xs font-bold uppercase tracking-wider text-white/65">
                    {coach.school}
                  </div>


                  {coach.url && coach.instagram && <a
                    href={coach.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-black text-white/70 transition hover:border-lime-400/40 hover:text-lime-400"
                  >
                    Instagram&nbsp;
                    <span className="text-lime-400">
                      {coach.instagram}
                    </span>

                  </a>}
                  {coach.program && (
                    <Link href={coach.program} className="mt-5 inline-flex rounded-full border border-lime-400/30 bg-lime-400/10 px-4 py-2 text-xs font-black text-lime-400 transition hover:bg-lime-400 hover:text-black">Big Man 5v5 Program + Signup</Link>
                  )}


                  <p className="mt-6 max-w-3xl text-sm leading-7 text-white/60">
                    {coach.bio}
                  </p>


                  <div className="mt-8 grid gap-8 md:grid-cols-2">

                    <div>

                      <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/65">
                        Playing Career
                      </div>

                      <div className="mt-4 space-y-2">

                        {coach.playing.map((item) => (
                          <div
                            key={item}
                            className="flex gap-3 text-sm text-white/65"
                          >
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime-400" />

                            {item}
                          </div>
                        ))}

                      </div>

                    </div>


                    <div>

                      <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/65">
                        Coaching + Development
                      </div>

                      <div className="mt-4 space-y-2">

                        {coach.development.map((item) => (
                          <div
                            key={item}
                            className="flex gap-3 text-sm text-white/65"
                          >
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime-400" />

                            {item}
                          </div>
                        ))}

                      </div>

                    </div>

                  </div>

                </div>

              </div>

            </article>
          ))}

        </div>

      </section>

    </main>
  );
}
