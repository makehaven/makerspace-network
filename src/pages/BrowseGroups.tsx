import GroupList from '../components/GroupList';

export default function BrowseGroups() {
  return (
    <>
      <section className="hero">
        <div className="wrap narrow">
          <h1>Groups</h1>
          <p className="lede">
            A region is where your makerspace is. A group is for makerspaces that have something else in
            common, such as their size or the kind of place they're in. A space can belong to both.
          </p>
        </div>
      </section>
      <div className="wrap narrow" style={{ paddingTop: 34, paddingBottom: 60 }}><GroupList /></div>
    </>
  );
}
