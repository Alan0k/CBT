import React, { useState } from 'react';

interface NeonSchoolDisplayProps {
  schoolName?: string;
}

const LEARNING_BIBLE_VERSES: Array<{ reference: string; text: string }> = [
  {
    reference: 'Amsal 1:5',
    text: 'Baiklah orang bijak mendengar dan menambah ilmu dan baiklah orang yang berpengertian memperoleh bahan pertimbangan.',
  },
  {
    reference: 'Amsal 1:7',
    text: 'Takut akan TUHAN adalah permulaan pengetahuan, tetapi orang bodoh menghina hikmat dan didikan.',
  },
  {
    reference: 'Amsal 2:6',
    text: 'Karena TUHANlah yang memberikan hikmat, dari mulut-Nya datang pengetahuan dan kepandaian.',
  },
  {
    reference: 'Amsal 4:7',
    text: 'Permulaan hikmat ialah: perolehlah hikmat dan dengan segala yang kauperoleh itu perolehlah pengertian.',
  },
  {
    reference: 'Amsal 18:15',
    text: 'Hati orang berpengertian memperoleh pengetahuan, dan telinga orang bijak menuntut pengetahuan.',
  },
  {
    reference: 'Amsal 23:12',
    text: 'Arahkanlah hatimu kepada didikan, dan telingamu kepada kata-kata pengetahuan.',
  },
  {
    reference: 'Amsal 9:9',
    text: 'Berilah nasihat kepada orang bijak, maka ia akan menjadi lebih bijak, ajarilah orang benar, maka pengetahuannya akan bertambah.',
  },
  {
    reference: 'Yakobus 1:5',
    text: 'Tetapi apabila di antara kamu ada yang kekurangan hikmat, hendaklah ia memintakannya kepada Allah, yang memberikan kepada semua orang dengan murah hati dan dengan tidak membangkit-bangkit, maka hal itu akan diberikan kepadanya.',
  },
  {
    reference: 'Kolose 3:23',
    text: 'Apapun juga yang kamu perbuat, perbuatlah dengan segenap hatimu seperti untuk Tuhan dan bukan untuk manusia.',
  },
  {
    reference: '2 Timotius 2:15',
    text: 'Usahakanlah supaya engkau layak di hadapan Allah sebagai seorang pekerja yang tidak usah malu, yang berterus terang memberitakan perkataan kebenaran itu.',
  },
  {
    reference: 'Mazmur 119:105',
    text: 'Firman-Mu itu pelita bagi kakiku dan terang bagi jalanku.',
  },
  {
    reference: 'Filipi 4:13',
    text: 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.',
  },
];

export const NeonSchoolDisplay: React.FC<NeonSchoolDisplayProps> = ({
  schoolName = 'SMP KRISTEN WAIBAKUL',
}) => {
  const [verse] = useState<{ reference: string; text: string }>(() => {
    const idx = Math.floor(Math.random() * LEARNING_BIBLE_VERSES.length);
    return LEARNING_BIBLE_VERSES[idx];
  });

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] bg-white flex flex-col items-center justify-center px-6 select-none">
      <div className="relative flex flex-col items-center justify-center py-10 px-6 max-w-3xl text-center">
        {/* Top neon accent bar */}
        <div
          aria-hidden="true"
          className="neon-tube-bar mb-6 h-1.5 w-40 rounded-full bg-sky-500 shadow-[0_0_16px_rgba(14,165,233,0.75),0_0_32px_rgba(37,99,235,0.45)]"
        />

        {/* Neon tube lettering on crisp white background */}
        <h1
          className="neon-sign-text font-display text-center text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-[0.12em] uppercase text-sky-600"
          style={{
            WebkitTextStroke: '1px rgba(2, 132, 199, 0.35)',
          }}
        >
          {schoolName.toUpperCase()}
        </h1>

        {/* Bottom neon accent bar */}
        <div
          aria-hidden="true"
          className="neon-tube-bar mt-6 h-1.5 w-56 rounded-full bg-blue-600 shadow-[0_0_16px_rgba(37,99,235,0.75),0_0_32px_rgba(14,165,233,0.45)]"
        />

        {/* Bible verse about learning that changes on every page refresh */}
        <blockquote className="mt-10 max-w-2xl space-y-2.5">
          <p className="text-base sm:text-lg italic text-slate-600 leading-relaxed text-balance">
            “{verse.text}”
          </p>
          <footer className="text-xs sm:text-sm font-semibold tracking-wide text-sky-700 font-mono">
            — {verse.reference}
          </footer>
        </blockquote>
      </div>
    </div>
  );
};
