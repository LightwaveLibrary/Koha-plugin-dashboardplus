package Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Stats;

# The numbers behind the "More Details" pop-up. Every function takes a DBI handle and
# returns plain data; nothing here writes to the database.
#
# Per-library results are hashrefs keyed by library code (branchcode), so the
# script can lay them out in the same library order as the circulation table.

use Modern::Perl;

our @WIDGETS = qw(holds transfers overdues trend hours top_titles collection patrons queues);

my $CIRC_TYPES  = q{'issue','renew','return'};
my $MONTH_START = q{( CURDATE() - INTERVAL ( DAYOFMONTH( CURDATE() ) - 1 ) DAY )};

sub _by_branch {
    my ( $dbh, $sql, @bind ) = @_;
    my %out;
    for my $r ( @{ $dbh->selectall_arrayref( $sql, { Slice => {} }, @bind ) } ) {
        my $code = delete $r->{branch} // next;
        $out{$code} = { map { $_ => 0 + ( $r->{$_} // 0 ) } keys %$r };
    }
    return \%out;
}

sub _merge {
    my %out;
    for my $part (@_) {
        for my $code ( keys %$part ) {
            $out{$code}{$_} = $part->{$code}{$_} for keys %{ $part->{$code} };
        }
    }
    return \%out;
}

sub holds {
    my ($dbh) = @_;
    return _merge(
        _by_branch(
            $dbh, q{
            SELECT branchcode AS branch,
                   COUNT(*) AS waiting,
                   COALESCE( SUM( expirationdate IS NOT NULL
                                  AND expirationdate <= CURDATE() + INTERVAL 3 DAY ), 0 ) AS expiring
              FROM reserves
             WHERE found = 'W'
          GROUP BY branchcode
        }
        ),
        _by_branch(
            $dbh, q{
            SELECT holdingbranch AS branch, COUNT(*) AS to_pull
              FROM tmp_holdsqueue
          GROUP BY holdingbranch
        }
        ),
    );
}

sub transfers {
    my ($dbh) = @_;
    return _by_branch(
        $dbh, q{
        SELECT tobranch AS branch,
               COUNT(*) AS in_transit,
               COALESCE( SUM( datesent < NOW() - INTERVAL 7 DAY ), 0 ) AS stuck
          FROM branchtransfers
         WHERE datesent IS NOT NULL
           AND datearrived IS NULL
           AND datecancelled IS NULL
      GROUP BY tobranch
    }
    );
}

sub overdues {
    my ($dbh) = @_;
    return _by_branch(
        $dbh, q{
        SELECT branchcode AS branch,
               COUNT(*) AS items,
               COUNT( DISTINCT borrowernumber ) AS patrons
          FROM issues
         WHERE date_due < NOW()
      GROUP BY branchcode
    }
    );
}

# Daily circulation (checkouts, renewals, checkins) for the last 14 days, oldest
# first, with the last 7 days and the 7 before them added up.
sub trend {
    my ($dbh) = @_;
    my $rows = $dbh->selectall_arrayref(
        qq{
        SELECT branch, DATEDIFF( CURDATE(), DATE(datetime) ) AS days_ago, COUNT(*) AS n
          FROM statistics
         WHERE type IN ($CIRC_TYPES)
           AND datetime >= CURDATE() - INTERVAL 13 DAY
      GROUP BY branch, days_ago
    }, { Slice => {} }
    );
    my %out;
    for my $r (@$rows) {
        next unless defined $r->{branch} && $r->{days_ago} >= 0 && $r->{days_ago} <= 13;
        my $t = $out{ $r->{branch} } //= { daily => [ (0) x 14 ], last7 => 0, prev7 => 0 };
        $t->{daily}[ 13 - $r->{days_ago} ] = 0 + $r->{n};
        $t->{ $r->{days_ago} < 7 ? 'last7' : 'prev7' } += $r->{n};
    }
    return \%out;
}

# Circulation by hour of day, all libraries together: [ { hour, count } ].
sub hours {
    my ($dbh) = @_;
    my $rows = $dbh->selectall_arrayref(
        qq{
        SELECT HOUR(datetime) AS hour, COUNT(*) AS count
          FROM statistics
         WHERE type IN ($CIRC_TYPES)
           AND datetime >= CURDATE()
      GROUP BY hour
      ORDER BY hour
    }, { Slice => {} }
    );
    return [ map { { hour => 0 + $_->{hour}, count => 0 + $_->{count} } } @$rows ];
}

sub top_titles {
    my ($dbh) = @_;
    my $rows = $dbh->selectall_arrayref(
        qq{
        SELECT b.biblionumber, b.title, b.author, COUNT(*) AS count
          FROM statistics s
          JOIN items i  ON i.itemnumber = s.itemnumber
          JOIN biblio b ON b.biblionumber = i.biblionumber
         WHERE s.type = 'issue'
           AND s.datetime >= $MONTH_START
      GROUP BY b.biblionumber, b.title, b.author
      ORDER BY count DESC, b.title
         LIMIT 10
    }, { Slice => {} }
    );
    return [
        map {
            {
                biblio_id => 0 + $_->{biblionumber},
                title     => $_->{title}  // '',
                author    => $_->{author} // '',
                count     => 0 + $_->{count},
            }
        } @$rows
    ];
}

sub collection {
    my ($dbh) = @_;
    return _merge(
        _by_branch(
            $dbh, qq{
            SELECT homebranch AS branch, COUNT(*) AS added
              FROM items
             WHERE dateaccessioned >= $MONTH_START
          GROUP BY homebranch
        }
        ),
        _by_branch(
            $dbh, qq{
            SELECT homebranch AS branch, COUNT(*) AS lost
              FROM items
             WHERE itemlost <> 0
               AND itemlost_on >= $MONTH_START
          GROUP BY homebranch
        }
        ),
    );
}

# $school_year_start is a date, 'YYYY-MM-DD'.
sub patrons {
    my ( $dbh, $school_year_start ) = @_;
    return _merge(
        _by_branch(
            $dbh, q{
            SELECT branchcode AS branch, COUNT(*) AS total
              FROM borrowers
          GROUP BY branchcode
        }
        ),
        _by_branch(
            $dbh, qq{
            SELECT branchcode AS branch, COUNT(*) AS new
              FROM borrowers
             WHERE dateenrolled >= $MONTH_START
          GROUP BY branchcode
        }
        ),
        _by_branch(
            $dbh, q{
            SELECT bo.branchcode AS branch, COUNT( DISTINCT s.borrowernumber ) AS active
              FROM statistics s
              JOIN borrowers bo ON bo.borrowernumber = s.borrowernumber
             WHERE s.type = 'issue'
               AND s.datetime >= ?
          GROUP BY bo.branchcode
        }, $school_year_start
        ),
    );
}

sub queues {
    my ($dbh) = @_;
    my ($suggestions) = $dbh->selectrow_array(q{SELECT COUNT(*) FROM suggestions WHERE status = 'ASKED'});
    my ($updates) =
        $dbh->selectrow_array(q{SELECT COUNT(*) FROM borrower_modifications WHERE borrowernumber > 0});
    my ($no_barcode) = $dbh->selectrow_array(q{SELECT COUNT(*) FROM items WHERE barcode IS NULL OR barcode = ''});
    return {
        suggestions    => 0 + ( $suggestions // 0 ),
        patron_updates => 0 + ( $updates     // 0 ),
        no_barcode     => 0 + ( $no_barcode  // 0 ),
    };
}

# The first day of the current school year, given its start as 'MM-DD' and today
# as [ year, month, day ].
sub school_year_start {
    my ( $mmdd, $today ) = @_;
    my ( $m, $d ) = ( $mmdd // '' ) =~ /^(\d{1,2})-(\d{1,2})$/ ? ( $1, $2 ) : ( 8, 1 );
    ( $m, $d ) = ( 8, 1 ) unless $m >= 1 && $m <= 12 && $d >= 1 && $d <= 31;
    my ( $y, $tm, $td ) = @$today;
    $y-- if $tm < $m || ( $tm == $m && $td < $d );
    return sprintf '%04d-%02d-%02d', $y, $m, $d;
}

1;
