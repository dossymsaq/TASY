import riderImg from '../assets/rider.webp'

export const View = () => <div className="view" aria-hidden><div className="city" /><div className="ground"><div className="trees" /><div className="road"><i /><i /><i /></div></div></div>
export const Rider = () => <div className="rider" aria-hidden><div className="wind"><i /><i /><i /></div><div className="bob"><img src={riderImg} width="900" height="1011" alt="" /><div className="wheel front"><i /></div><div className="wheel rear"><i /></div></div></div>
/** Заставка: курьер едет по городу. Там, где раньше экран был пустым. */
export const Ride = () => <div className="ride" aria-hidden><View /><Rider /></div>
