import { ImgHTMLAttributes } from 'react';

/**
 * The ZeroG logo image. For the header brand use <Brand> from '@/Components/Station'
 * (framed logo + wordmark). Wrap a standalone logo in <span className="brand-frame">.
 */
export default function ApplicationLogo(props: ImgHTMLAttributes<HTMLImageElement>) {
    return <img src="/images/logo.png" alt="" {...props} />;
}
