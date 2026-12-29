'use client';

import { Youtube, Video, Twitter, Linkedin, Store, Globe, Newspaper } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  PERSONAL_CHANNELS,
  QUICKEXIT_CHANNELS,
  QUICKEXIT_MEDIA_URL,
  STIRI_AI_URL,
} from '@/lib/public-channels';

const ITEM_CLASS =
  'flex items-center gap-4 opacity-70 hover:opacity-100 transition-all group';

export default function SocialStats() {
  const t = useTranslations('home.socialStats');

  return (
    <section className="py-10 border-y border-white/5 bg-white/[0.02] backdrop-blur-sm">
      <div className="container mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 items-center justify-items-center">
              
              <a href={PERSONAL_CHANNELS.youtube} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label="YouTube">
                  <div className="p-3 bg-red-500/10 rounded-full group-hover:bg-red-500/20 transition-colors">
                    <Youtube size={24} className="text-red-500"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">96.6K</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('youtubeLabel')}</span>
                  </div>
              </a>

              <a href={PERSONAL_CHANNELS.tiktok} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label="TikTok">
                  <div className="p-3 bg-pink-500/10 rounded-full group-hover:bg-pink-500/20 transition-colors">
                    <Video size={24} className="text-pink-500"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">118K</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('tiktokLabel')}</span>
                  </div>
              </a>

              <a href={PERSONAL_CHANNELS.x} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label="X">
                  <div className="p-3 bg-white/10 rounded-full group-hover:bg-white/20 transition-colors">
                    <Twitter size={24} className="text-white"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">56.7K</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('twitterLabel')}</span>
                  </div>
              </a>

              <a href={PERSONAL_CHANNELS.linkedin} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label="LinkedIn">
                  <div className="p-3 bg-blue-500/10 rounded-full group-hover:bg-blue-500/20 transition-colors">
                    <Linkedin size={24} className="text-blue-500"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">13.2K</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('linkedinLabel')}</span>
                  </div>
              </a>

          </div>

          <div className="mt-10 pt-8 border-t border-white/5">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center mb-6">
              {t('quickExitGroup')}
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 items-center justify-items-center">
              <a href={QUICKEXIT_CHANNELS.site} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label={t('quickExitSiteAria')}>
                  <div className="p-3 bg-emerald-500/10 rounded-full group-hover:bg-emerald-500/20 transition-colors">
                    <Store size={24} className="text-emerald-400"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">QuickExit</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('siteLabel')}</span>
                  </div>
              </a>

              <a href={QUICKEXIT_CHANNELS.youtube} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label={t('quickExitYoutubeAria')}>
                  <div className="p-3 bg-red-500/10 rounded-full group-hover:bg-red-500/20 transition-colors">
                    <Youtube size={24} className="text-red-500"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">QuickExit</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('youtubeChannelLabel')}</span>
                  </div>
              </a>

              <a href={QUICKEXIT_CHANNELS.tiktok} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label={t('quickExitTiktokAria')}>
                  <div className="p-3 bg-pink-500/10 rounded-full group-hover:bg-pink-500/20 transition-colors">
                    <Video size={24} className="text-pink-500"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">QuickExit</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('tiktokChannelLabel')}</span>
                  </div>
              </a>

              <a href={QUICKEXIT_CHANNELS.x} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label={t('quickExitXAria')}>
                  <div className="p-3 bg-white/10 rounded-full group-hover:bg-white/20 transition-colors">
                    <Twitter size={24} className="text-white"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">QuickExit</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('xChannelLabel')}</span>
                  </div>
              </a>
            </div>
          </div>

          <div className="mt-10 pt-8 border-t border-white/5">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center mb-6">
              {t('moreChannelsGroup')}
            </p>
            <div className="grid grid-cols-2 md:grid-cols-2 gap-8 items-center justify-items-center max-w-2xl mx-auto">
              <a href={QUICKEXIT_MEDIA_URL} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label={t('quickExitMediaAria')}>
                  <div className="p-3 bg-cyan-500/10 rounded-full group-hover:bg-cyan-500/20 transition-colors">
                    <Globe size={24} className="text-cyan-400"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">QuickExit Media</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('siteLabel')}</span>
                  </div>
              </a>

              <a href={STIRI_AI_URL} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS} aria-label={t('stiriAiAria')}>
                  <div className="p-3 bg-violet-500/10 rounded-full group-hover:bg-violet-500/20 transition-colors">
                    <Newspaper size={24} className="text-violet-400"/>
                  </div>
                  <div>
                    <span className="text-xl font-bold block leading-none text-white">{t('stiriAiName')}</span>
                    <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest">{t('siteLabel')}</span>
                  </div>
              </a>
            </div>
          </div>
      </div>
    </section>
  );
}
