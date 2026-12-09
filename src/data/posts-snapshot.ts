// Last known posts (2026-12-10); the card shows date, title and subtitle only. Used only when the feed can't be reached at build time.
import type { Post } from './rss';

const u = (slug: string) => `https://dearfintech.dev/entry/${encodeURIComponent(slug)}`;

export const snapshot: Post[] = [
  {
    title: '한국거래소는 불법 공매도를 어떻게 적발할까?',
    subtitle: '공매도 중앙점검시스템(NSDS)과 금융 시장감시 아키텍처',
    href: u('한국거래소는-불법-공매도를-어떻게-적발할까-공매도-중앙점검시스템-NSDS-금융-시장감시-아키텍처'),
    date: '2026.12.09',
    excerpt: '',
  },
  {
    title: 'API 명세와 실제 서버의 동작이 다르다면?',
    subtitle: 'QAIMA의 OpenAPI 도입과 API 계약 검증 설계',
    href: u('API-명세와-실제-서버의-동작이-다르다면-QAIMA의-OpenAPI-도입과-API-계약-검증-설계'),
    date: '2026.12.07',
    excerpt: '',
  },
  {
    title: 'ETF의 시장가격은 어떻게 순자산가치에 수렴할까?',
    subtitle: '지정참가회사(AP), 유동성공급자(LP)와 차익거래의 시장 구조',
    href: u('ETF-시장가격-순자산가치-수렴-AP-LP-차익거래-구조'),
    date: '2026.12.06',
    excerpt: '',
  },
  {
    title: '실시간 금융 데이터는 언제 확정할 수 있을까?',
    subtitle: 'Apache Flink의 Event Time, Watermark와 스트리밍 데이터 처리 설계',
    href: u('실시간-금융-데이터는-언제-확정할-수-있을까-Apache-Flink의-Event-Time-Watermark와-스트리밍-데이터-처리-설계'),
    date: '2026.12.05',
    excerpt: '',
  },
  {
    title: '파이썬 루프는 정말 느릴까?',
    subtitle: '100만 행 시세 집계로 재본 다섯 가지 방법의 값',
    href: u('파이썬-루프는-정말-느릴까-100만-행-시세-집계로-재본-다섯-가지-방법의-값'),
    date: '2026.12.04',
    excerpt: '',
  },
  {
    title: '증권사의 실시간 호가창은 어떻게 만들어질까?',
    subtitle: 'FIX Protocol과 Order Book의 데이터 동기화 구조',
    href: u('증권사의-실시간-호가창은-어떻게-만들어질까-FIX-Protocol과-Order-Book의-데이터-동기화-구조'),
    date: '2026.12.03',
    excerpt: '',
  },
];
